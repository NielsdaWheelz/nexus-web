package app.nexus.android

import android.Manifest
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Message
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.OptIn
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.MediaController
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionError
import androidx.media3.session.SessionResult
import androidx.media3.session.SessionToken
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import org.json.JSONObject
import app.nexus.android.offline.OfflineBridge
import app.nexus.android.offline.OfflineJobs
import app.nexus.android.offline.OfflineStore
import app.nexus.android.playback.NexusPlaybackService
import app.nexus.android.playback.PlayerBridge
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.MoreExecutors
import java.util.concurrent.CancellationException
import java.util.concurrent.ExecutionException

@OptIn(UnstableApi::class)
class MainActivity : AppCompatActivity() {
    internal lateinit var webView: WebView
    internal lateinit var shellChromeClient: WebChromeClient
    private lateinit var root: FrameLayout
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private val nexusBaseUri = Uri.parse(BuildConfig.NEXUS_BASE_URL)
    private val deviceSession by lazy { DeviceSession.get(this) }
    private val appRouter by lazy { AppRouter(this, deviceSession) }
    private lateinit var authoredBridge: app.nexus.android.authored.AuthoredBridge
    private lateinit var appBridge: AppBridge
    private var authAttempt: DeviceSession.Attempt? = null
    private var browserWasPaused = false
    private var pendingAppLink: Uri? = null
    private var pendingAppLinkSequence = 0L
    private var appDocumentGeneration = 0L
    private val googleSignInController by lazy { GoogleSignInController(this) }
    private var offline: OfflineBridge? = null

    private var playerController: MediaController? = null
    private var playerControllerFuture: ListenableFuture<MediaController>? = null
    private var playerLifecycleClosing = false
    private lateinit var playerBridge: PlayerBridge

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = fileChooserCallback ?: return@registerForActivityResult
            fileChooserCallback = null
            callback.onReceiveValue(
                if (result.resultCode == Activity.RESULT_OK) {
                    val data = result.data
                    val clips = data?.clipData
                    if (clips != null) {
                        (0 until clips.itemCount).mapNotNull { clips.getItemAt(it).uri }.toTypedArray()
                    } else data?.data?.let { arrayOf(it) }
                } else {
                    null
                }
            )
        }

    private var recoveryDestination: CompletableDeferred<Uri?>? = null
    private val recoveryArchiveLauncher =
        registerForActivityResult(ActivityResultContracts.CreateDocument("application/x-tar")) { destination ->
            val request = recoveryDestination
            recoveryDestination = null
            request?.complete(destination)
        }

    private suspend fun chooseRecoveryArchive(): Uri? {
        check(recoveryDestination == null)
        val request = CompletableDeferred<Uri?>()
        recoveryDestination = request
        try {
            recoveryArchiveLauncher.launch("nexus-image-recovery.tar")
        } catch (error: Exception) {
            recoveryDestination = null
            throw error
        }
        return request.await()
    }

    private var cardsPermissionResult: CompletableDeferred<Unit>? = null
    private val cardsPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) {
            val result = cardsPermissionResult
            cardsPermissionResult = null
            result?.complete(Unit)
        }

    private suspend fun requestCardsPermission() {
        if (Build.VERSION.SDK_INT < 33 ||
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return
        val result = cardsPermissionResult ?: CompletableDeferred<Unit>().also {
            cardsPermissionResult = it
            cardsPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        result.await()
    }

    private sealed interface NoteImagePicker {
        object Idle : NoteImagePicker
        class Awaiting(val result: CompletableDeferred<Uri?>) : NoteImagePicker
        object Draining : NoteImagePicker
    }
    private var noteImagePicker: NoteImagePicker = NoteImagePicker.Idle
    private val noteImageLauncher =
        registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
            val request = noteImagePicker as? NoteImagePicker.Awaiting
            noteImagePicker = NoteImagePicker.Idle
            request?.result?.complete(uri)
        }

    private suspend fun chooseNoteImage(): Uri? {
        if (noteImagePicker !== NoteImagePicker.Idle) return null
        val request = NoteImagePicker.Awaiting(CompletableDeferred())
        noteImagePicker = request
        try {
            noteImageLauncher.launch(arrayOf("image/png", "image/jpeg", "image/webp"))
        } catch (error: Exception) {
            noteImagePicker = NoteImagePicker.Idle
            throw error
        }
        return try {
            request.result.await()
        } finally {
            // A retired editor cannot receive a later Android result. The
            // launcher stays reserved until its callback consumes that result.
            if (noteImagePicker === request) noteImagePicker = NoteImagePicker.Draining
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putBoolean("noteImageLaunched", noteImagePicker !== NoteImagePicker.Idle)
        super.onSaveInstanceState(outState)
    }

    @Suppress("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.auto(
                lightScrim = Color.BLACK,
                darkScrim = Color.BLACK,
                detectDarkMode = { true },
            ),
        )
        super.onCreate(savedInstanceState)
        // A restored platform result belongs to the previous Activity's editor.
        if (savedInstanceState?.getBoolean("noteImageLaunched") == true) noteImagePicker = NoteImagePicker.Draining

        webView = WebView(this)
        NexusWebView.configure(webView)
        appBridge = AppBridge(webView, deviceSession, ::signIn, ::flushAppLink, ::requestCardsPermission)
        authoredBridge = app.nexus.android.authored.AuthoredBridge(webView, deviceSession, ::chooseRecoveryArchive, ::chooseNoteImage)
        val bridgeAvailable = appBridge.install() && authoredBridge.install()
        if (Build.VERSION.SDK_INT >= 34) {
            val store = OfflineStore.get(this)
            offline = OfflineBridge(webView, store).also { it.install() }
        }
        playerBridge = PlayerBridge(webView) {
            if (playerController == null) {
                connectPlayerController()
            }
            playerController
        }
        playerBridge.install()
        connectPlayerController()

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return false
                if (!request.isForMainFrame) {
                    return false
                }
                if (isNativeAuthUri(uri)) {
                    handleAuthUri(uri)
                    return true
                }
                if (appRouter.isAppRoute(uri) && request.method == "GET") {
                    if (isShareRoute(uri) || webView.url?.let { isShareRoute(Uri.parse(it)) } == true) {
                        routeUrl(uri)
                        return true
                    }
                    return false
                }
                if (isOwnedUrl(uri) && request.method != "GET") return false
                openBrowser(uri)
                return true
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                appDocumentGeneration += 1
                appBridge.onPageStarted()
                authoredBridge.onPageStarted()
                offline?.onPageStarted()
                playerBridge.onPageStarted()
            }

            override fun onReceivedHttpError(
                view: WebView?,
                request: WebResourceRequest?,
                errorResponse: WebResourceResponse?,
            ) {
                if (request == null || !appRouter.isOwned(request.url) ||
                    request.url.path?.startsWith("/_nexus/") == true) return
                if (errorResponse?.statusCode in setOf(401, 426) &&
                    deviceSession.remoteAdmission in setOf("Ready", "Unavailable")) deviceSession.requestCheck()
            }

            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?,
            ): WebResourceResponse? {
                return request?.let(appRouter::intercept)
            }
        }

        shellChromeClient = object : WebChromeClient() {
            override fun onCreateWindow(
                view: WebView?,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message?
            ): Boolean {
                if (!isUserGesture) {
                    return false
                }
                val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
                val popupWebView = WebView(this@MainActivity)
                NexusWebView.configure(popupWebView)

                var handled = false
                popupWebView.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(
                        view: WebView?,
                        request: WebResourceRequest?
                    ): Boolean {
                        val uri = request?.url ?: return true
                        if (handled) {
                            return true
                        }
                        handled = true
                        routeUrl(uri)
                        popupWebView.destroy()
                        return true
                    }

                    override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                        if (handled || url == null) {
                            return
                        }
                        handled = true
                        routeUrl(Uri.parse(url))
                        view?.stopLoading()
                        popupWebView.destroy()
                    }
                }

                transport.webView = popupWebView
                resultMsg.sendToTarget()
                return true
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                if (filePathCallback == null) {
                    return false
                }
                this@MainActivity.fileChooserCallback?.onReceiveValue(null)
                this@MainActivity.fileChooserCallback = filePathCallback

                val mimeTypes = fileChooserParams?.acceptTypes.orEmpty()
                    .flatMap { it.split(',') }
                    .map { it.trim() }
                    .filter { '/' in it }
                val chooserIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    if (mimeTypes.isNotEmpty()) putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes.toTypedArray())
                    if (fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                }

                return try {
                    fileChooserLauncher.launch(chooserIntent)
                    true
                } catch (_: ActivityNotFoundException) {
                    this@MainActivity.fileChooserCallback?.onReceiveValue(null)
                    this@MainActivity.fileChooserCallback = null
                    false
                }
            }
        }

        webView.webChromeClient = shellChromeClient
        val statusBarProtection = View(this).apply {
            id = R.id.status_bar_protection
            setBackgroundColor(Color.BLACK)
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        val webViewLayout = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT,
        )
        root = FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            addView(webView, webViewLayout)
            addView(
                statusBarProtection,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    0,
                    Gravity.TOP
                )
            )
        }
        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
            )
            val bottom = maxOf(bars.bottom, insets.getInsets(WindowInsetsCompat.Type.ime()).bottom)
            if (webViewLayout.leftMargin != bars.left || webViewLayout.topMargin != bars.top ||
                webViewLayout.rightMargin != bars.right || webViewLayout.bottomMargin != bottom
            ) {
                webViewLayout.setMargins(bars.left, bars.top, bars.right, bottom)
                webView.layoutParams = webViewLayout
            }
            statusBarProtection.layoutParams.height = bars.top
            statusBarProtection.requestLayout()
            appBridge.setKeyboardVisible(insets.isVisible(WindowInsetsCompat.Type.ime()))
            // native layout has already excluded these occlusions from the web viewport.
            WindowInsetsCompat.CONSUMED
        }
        setContentView(root)
        root.requestApplyInsets()

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    val generation = appDocumentGeneration
                    val sequence = pendingAppLinkSequence
                    val pending = pendingAppLink
                    val url = webView.url
                    val history = webView.copyBackForwardList()
                    val index = history.currentIndex
                    val previous = if (index > 0) history.getItemAtIndex(index - 1)?.url else null
                    val canGoBack = webView.canGoBack()
                    fun stillCurrent(): Boolean {
                        if (isFinishing || isDestroyed || generation != appDocumentGeneration ||
                            sequence != pendingAppLinkSequence || pending != pendingAppLink || webView.url != url) return false
                        val current = webView.copyBackForwardList()
                        return current.currentIndex == index && current.currentItem?.url == history.currentItem?.url &&
                            (if (index > 0) current.getItemAtIndex(index - 1)?.url else null) == previous &&
                            webView.canGoBack() == canGoBack
                    }
                    fun leave() {
                        if (!stillCurrent()) return
                        // the accepted transition supersedes only the request captured at back entry.
                        pendingAppLink = null
                        if (canGoBack) webView.goBack()
                        else {
                            isEnabled = false
                            try {
                                onBackPressedDispatcher.onBackPressed()
                            } finally {
                                isEnabled = true
                            }
                        }
                    }
                    try {
                        webView.evaluateJavascript(
                            "(function(){try{var event=new KeyboardEvent('keydown'," +
                                "{key:'Escape',bubbles:true,cancelable:true});" +
                                "document.dispatchEvent(event);return event.defaultPrevented;" +
                                "}catch(error){return null;}})()",
                        ) { handled ->
                            if (!stillCurrent() || handled == "true") return@evaluateJavascript
                            if (handled != "false") { showExitFailure(); return@evaluateJavascript }
                            val guarded = if (canGoBack) url?.let { isShareRoute(Uri.parse(it)) } == true ||
                                previous?.let { isShareRoute(Uri.parse(it)) } == true
                            else url?.let { isOwnedUrl(Uri.parse(it)) } == true
                            if (guarded) requestDocumentExit(::stillCurrent) { allowed -> if (allowed) leave() }
                            else leave()
                        }
                    } catch (error: RuntimeException) {
                        if (!stillCurrent()) return
                        Log.e("Nexus", "Could not check renderer before back", error)
                        showExitFailure()
                    }
                }
            }
        )

        if (!bridgeAvailable) {
            root.removeView(webView)
            root.addView(TextView(this).apply {
                text = "update android system webview to open nexus"
                setTextColor(Color.WHITE)
                setBackgroundColor(Color.BLACK)
                gravity = Gravity.CENTER
            }, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            return
        }
        val launch = intent
        lifecycleScope.launch {
            try { deviceSession.initialize() } catch (_: LocalStateError) { /* entry owns visible repair state */ }
            CardsReminder.ensureArmed(this@MainActivity)
            loadUrlFromIntent(launch.takeIf { intent === it })
            deviceSession.setForeground(true)
        }
    }

    private fun showExitFailure() {
        AlertDialog.Builder(this)
            .setTitle("couldn’t leave")
            .setMessage("the app couldn’t check unsaved work. return to your work and try again.")
            .setPositiveButton(android.R.string.ok, null)
            .show()
    }

    /** a reply belongs to the captured transition; a failed check never permits leaving. */
    private fun requestDocumentExit(stillCurrent: () -> Boolean, onDecision: (Boolean) -> Unit) {
        if (!stillCurrent()) return
        try {
            webView.evaluateJavascript(
                "(function(){try{var event=new Event('nexus:request-exit',{cancelable:true});" +
                    "document.dispatchEvent(event);return event.defaultPrevented;}catch(error){return null;}})()",
            ) { blocked ->
                if (!stillCurrent()) return@evaluateJavascript
                when (blocked) {
                    "false" -> onDecision(true)
                    "true" -> onDecision(false)
                    else -> { onDecision(false); showExitFailure() }
                }
            }
        } catch (error: RuntimeException) {
            if (!stillCurrent()) return
            Log.e("Nexus", "Could not check unsaved work before exit", error)
            onDecision(false)
            showExitFailure()
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        webView.invalidate()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        routeNewIntent(intent)
    }

    internal fun routeNewIntent(intent: Intent) {
        if (intent.data != null) loadUrlFromIntent(intent)
    }

    private fun isNativeAuthUri(uri: Uri): Boolean =
        uri.scheme == "nexus" && uri.host == "auth"

    override fun onPause() {
        authoredBridge.setForeground(false)
        if (authAttempt != null) browserWasPaused = true
        CookieManager.getInstance().flush()
        webView.onPause()
        webView.pauseTimers()
        super.onPause()
    }

    override fun onStart() {
        super.onStart()
        connectPlayerController()
        playerBridge.setForeground(true)
        authoredBridge.setForeground(true)
    }

    override fun onStop() {
        playerBridge.setForeground(false)
        authoredBridge.setForeground(false)
        deviceSession.setForeground(false)
        // Request a best-effort freshness check when the workspace leaves the foreground.
        if (Build.VERSION.SDK_INT >= 34) OfflineJobs.scheduleSync(this)
        super.onStop()
    }

    override fun onResume() {
        super.onResume()
        if (Build.VERSION.SDK_INT >= 34) {
            lifecycleScope.launch(kotlinx.coroutines.Dispatchers.IO) {
                OfflineStore.get(this@MainActivity).initialize()
                OfflineJobs.schedule(this@MainActivity)
                OfflineJobs.scheduleSync(this@MainActivity)
            }
        }
        webView.onResume()
        webView.resumeTimers()
        if (::appBridge.isInitialized) { deviceSession.setForeground(true); authoredBridge.setForeground(true) }
        if (browserWasPaused) {
            browserWasPaused = false
            // onNewIntent runs before onResume for an actual handoff; it retires authAttempt.
            authAttempt?.let { current ->
                webView.post {
                    if (authAttempt === current) {
                        deviceSession.cancelAttempt(current)
                        authAttempt = null
                    }
                }
            }
        }
    }

    override fun onDestroy() {
        playerLifecycleClosing = true
        authAttempt?.let(deviceSession::cancelAttempt)
        authAttempt = null
        appBridge.close()
        authoredBridge.close()
        (noteImagePicker as? NoteImagePicker.Awaiting)?.let { request ->
            noteImagePicker = NoteImagePicker.Draining
            request.result.cancel()
        }
        playerBridge.close()
        playerController?.release()
        playerController = null
        playerControllerFuture?.cancel(true)
        playerControllerFuture = null
        fileChooserCallback?.onReceiveValue(null)
        fileChooserCallback = null
        offline?.close()
        webView.stopLoading()
        (webView.parent as? ViewGroup)?.removeView(webView)
        webView.destroy()
        super.onDestroy()
    }

    private fun connectPlayerController() {
        if (
            isDestroyed ||
            playerLifecycleClosing ||
            playerController != null ||
            playerControllerFuture != null
        ) {
            return
        }
        val token = SessionToken(
            this,
            ComponentName(this, NexusPlaybackService::class.java),
        )
        val future = MediaController.Builder(this, token)
            .setListener(
                object : MediaController.Listener {
                    override fun onCustomCommand(
                        controller: MediaController,
                        command: SessionCommand,
                        args: Bundle,
                    ): ListenableFuture<SessionResult> {
                        if (controller === playerController && command.customAction == NexusPlaybackService.ACTION_EVENT) {
                            args.getString(NexusPlaybackService.ARG_JSON)
                                ?.let(playerBridge::onEvent)
                            return Futures.immediateFuture(
                                SessionResult(SessionResult.RESULT_SUCCESS)
                            )
                        }
                        return Futures.immediateFuture(
                            SessionResult(SessionError.ERROR_NOT_SUPPORTED)
                        )
                    }

                    override fun onDisconnected(controller: MediaController) {
                        runOnUiThread {
                            if (
                                playerController !== controller ||
                                isDestroyed ||
                                playerLifecycleClosing
                            ) {
                                return@runOnUiThread
                            }
                            playerController = null
                            connectPlayerController()
                        }
                    }
                }
            )
            .buildAsync()
        playerControllerFuture = future
        future.addListener(
            {
                val connected = try {
                    future.get()
                } catch (_: ExecutionException) {
                    // justify-ignore-error: a media session that will not bind
                    // leaves the shell without a player; the next command
                    // reconnects it.
                    null
                } catch (_: CancellationException) {
                    // justify-ignore-error: the shell cancelled this connection
                    // during teardown.
                    null
                } catch (_: InterruptedException) {
                    Thread.currentThread().interrupt()
                    null
                }
                runOnUiThread {
                    if (playerControllerFuture !== future || isDestroyed) {
                        connected?.release()
                        return@runOnUiThread
                    }
                    playerControllerFuture = null
                    if (connected == null) {
                        playerBridge.onControllerUnavailable()
                        return@runOnUiThread
                    }
                    playerController = connected
                    playerBridge.onControllerConnected()
                }
            },
            MoreExecutors.directExecutor(),
        )
    }

    internal fun routeUrl(uri: Uri) {
        if (isNativeAuthUri(uri)) { handleAuthUri(uri); return }
        if (!appRouter.isAppRoute(uri)) { openBrowser(uri); return }
        pendingAppLinkSequence += 1
        val current = webView.url?.let(Uri::parse)
        if (current != null && appRouter.isAppRoute(current)) {
            pendingAppLink = uri
            flushAppLink()
        } else if (isShareRoute(uri)) {
            pendingAppLink = null
            webView.loadUrl(uri.toString())
        } else {
            pendingAppLink = uri
            webView.loadUrl(BuildConfig.NEXUS_BASE_URL)
        }
    }

    /** The command owner acknowledges delivery; a boot or unbound document retains the latest link. */
    private fun flushAppLink() {
        val uri = pendingAppLink ?: return
        val current = webView.url?.let(Uri::parse) ?: return
        if (isFinishing || isDestroyed || !appRouter.isAppRoute(current)) return
        val generation = appDocumentGeneration
        val sequence = pendingAppLinkSequence
        fun stillCurrent() = !isFinishing && !isDestroyed && generation == appDocumentGeneration &&
            sequence == pendingAppLinkSequence && pendingAppLink == uri
        if (isShareRoute(current) || isShareRoute(uri)) {
            requestDocumentExit(::stillCurrent) { allowed ->
                pendingAppLink = null
                if (allowed) webView.loadUrl(uri.toString())
            }
            return
        }
        val href = (uri.encodedPath ?: "/") + (uri.encodedQuery?.let { "?$it" } ?: "") +
            (uri.encodedFragment?.let { "#$it" } ?: "")
        webView.evaluateJavascript(
            "(function(){var event=new CustomEvent('nexus:navigate',{cancelable:true,detail:{href:" +
                JSONObject.quote(href) + ",nativeSequence:" + sequence +
                "}});window.dispatchEvent(event);return event.defaultPrevented;})()",
        ) { handled ->
            if (handled == "true" && stillCurrent()) pendingAppLink = null
        }
    }

    private fun openBrowser(uri: Uri) {
        val target = if (isOwnedUrl(uri) && (uri.path?.startsWith("/account/") == true)) {
            uri.buildUpon().clearQuery().apply {
                for (name in uri.queryParameterNames) {
                    if (name != "expected_account_id") for (value in uri.getQueryParameters(name)) appendQueryParameter(name, value)
                }
                deviceSession.accountId()?.let { appendQueryParameter("expected_account_id", it.toString()) }
            }.build()
        } else uri
        openExternalUrl(target)
    }

    private suspend fun signIn(): String {
        val current = try { deviceSession.newAttempt() }
        catch (error: NexusOriginError) {
            if (error.code == "E_DIFFERENT_ACCOUNT") return "DifferentAccount"
            throw error
        }
        authAttempt = current
        val uri = nexusBaseUri.buildUpon().path("/login")
            .appendQueryParameter("flow", "handoff").appendQueryParameter("hc", current.challenge).build()
        try {
            CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(this, uri)
        } catch (_: ActivityNotFoundException) {
            deviceSession.cancelAttempt(current)
            authAttempt = null
            return "Failed"
        }
        return current.result.await()
    }

    internal fun startAuthFlow(triggerUri: Uri) {
        lifecycleScope.launch { signIn() }
    }

    private fun handleAuthUri(uri: Uri) {
        // An intent return is not a user closing the current custom tab.
        if (uri.path in setOf("/native", "/handoff")) browserWasPaused = false
        when (uri.path) {
            "/start" -> startAuthFlow(uri)
            "/native" -> {
                if (uri.getQueryParameter("provider") != "google" ||
                    deviceSession.currentAttempt(uri.getQueryParameter("hc")) == null) return
                authAttempt = null
                googleSignInController.signIn(uri)
            }
            "/handoff" -> {
                val challenge = uri.getQueryParameter("hc")
                val current = deviceSession.currentAttempt(challenge) ?: return
                authAttempt = null
                if (uri.getQueryParameter("error") == "oauth_user_cancelled") deviceSession.cancelAttempt(current)
                else lifecycleScope.launch { deviceSession.redeem(challenge, uri.getQueryParameter("code")) }
            }
        }
    }

    internal fun loadUrlFromIntent(intent: Intent?) {
        val uri = intent?.data
        if (uri == null) {
            if (webView.url == null) webView.loadUrl(BuildConfig.NEXUS_BASE_URL)
        } else {
            if (webView.url == null && !appRouter.isAppRoute(uri)) webView.loadUrl(BuildConfig.NEXUS_BASE_URL)
            routeUrl(uri)
        }
    }

    private fun isOwnedUrl(uri: Uri): Boolean = appRouter.isOwned(uri)

    private fun isShareRoute(uri: Uri): Boolean = isOwnedUrl(uri) && uri.path == "/share"

    private fun openExternalUrl(uri: Uri) {
        if (uri.scheme == "http" || uri.scheme == "https") {
            try {
                CustomTabsIntent.Builder()
                    .setShowTitle(true)
                    .build()
                    .launchUrl(this, uri)
                return
            } catch (_: ActivityNotFoundException) {
                // justify-ignore-error: fall back to the platform URL handler below.
            }
        }

        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: ActivityNotFoundException) {
            // justify-ignore-error: unsupported external schemes should not crash the shell.
        }
    }
}
