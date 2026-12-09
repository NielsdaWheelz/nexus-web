package app.nexus.android.authored

import android.content.ContentResolver
import android.net.Uri
import android.os.CancellationSignal
import android.util.Base64
import android.util.Log
import android.webkit.WebView
import androidx.webkit.WebViewFeature
import app.nexus.android.AppRouter
import app.nexus.android.BuildConfig
import app.nexus.android.DeviceSession
import app.nexus.android.NexusOriginClient
import app.nexus.android.NexusOriginError
import app.nexus.android.NexusNetworkError
import app.nexus.android.webkit.OwnedOriginWebMessage
import app.nexus.android.webkit.OwnedWebMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.nio.ByteBuffer
import java.util.UUID
import java.util.concurrent.atomic.AtomicReference
import kotlin.coroutines.EmptyCoroutineContext

/** Closed authored operations only. Frames reuse 24-kib raw chunks; renderer
 * inputs never select an account, file, URL or SQL. Source mainframes and all
 * subframes are excluded. The native account authority fences every callback.
 * The process-wide preparation mutex spans the JS preparation and exact local
 * settlement. Retirement releases its document lease; an already admitted SQL
 * operation still finishes under the commands mutex before a new owner can read
 * its source clock. Main-thread adoption rechecks document generation. Same-account
 * remote admission and foreground publication do not reopen local writing. */
private class AuthoredStorageError(cause: java.io.IOException) : java.io.IOException("couldn’t prepare notes on this device", cause)
private const val DIRECT_REQUEST_BYTES = 3 * 1024 * 1024
private val remoteOperations = setOf("register", "push", "pull", "snapshot", "scope_inputs", "scope_text_remote")
private val imageOperations = setOf(
    "image_upload", "image_debt", "image_recovery_state", "retry_refused_images",
    "export_images", "resume_image_recovery",
)
private val sha256Pattern = Regex("[0-9a-f]{64}")
private data class PickedOriginal(val sha256: String, val bytes: ByteArray)
private val replicationWrites = setOf(
    "acknowledge", "apply_remote", "reset_provisioning", "stage", "finish_provisioning",
    "scope_reset", "scope_revoke", "scope_metadata", "scope_text", "scope_reuse",
    "scope_normalized", "scope_normalization_reset", "scope_text_complete", "scope_publish",
)

private const val LOCAL_PROTOCOL_REVISION = 1

internal class AuthoredBridge(
    private val webView: WebView,
    private val session: DeviceSession,
    private val chooseImageArchive: (suspend () -> Uri?)? = null,
    private val chooseNoteImage: (suspend () -> Uri?)? = null,
) {
    private val context = webView.context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val framing = OwnedOriginWebMessage(webView, "nexusAuthored", BuildConfig.NEXUS_BASE_URL, { message(it) }, ::binary)
    private val imageLimits by lazy {
        context.assets.open("app/authored-schema.json").bufferedReader().use {
            JSONObject(it.readText()).getJSONObject("image_limits")
        }
    }
    private val router = AppRouter(context, session)
    private val origin = NexusOriginClient()
    private val requests = mutableMapOf<Long, Job>()
    private val uploads = mutableMapOf<String, Pair<Int, ByteArrayOutputStream>>()
    private val outputs = mutableMapOf<String, ByteArray>()
    private val stagedImages = mutableMapOf<UUID, AuthoredImage>()
    private var recentPick: PickedOriginal? = null
    private val indexOrders = mutableSetOf<String>()
    private var snapshot: File? = null
    private var lease: String? = null
    private var documentOwner: Pair<OwnedWebMessage, UUID>? = null
    @Volatile private var accountLifetime: Long? = null
    private var closed = false
    private var boundAccount: UUID? = null
    private val unsubscribeAccount = session.subscribe {
        if (!closed && boundAccount != null && boundAccount != session.accountId()) {
            onPageStarted()
            webView.loadUrl(BuildConfig.NEXUS_BASE_URL)
        }
    }
    private var foreground = false
    private var foregroundRevision = 0L
    fun setForeground(active: Boolean) {
        if (active) { foregroundOwner?.takeIf { it !== this }?.publishForeground(false); foregroundOwner = this }
        else if (foregroundOwner === this) foregroundOwner = null
        publishForeground(active)
    }
    private fun publishForeground(active: Boolean) {
        foreground = active; foregroundRevision++
        documentOwner?.let { (message, account) ->
            if (current(message, account)) message.replyProxy.postMessage(JSONObject().put("kind", "authored_foreground").put("active", active).put("revision", foregroundRevision.toString()).toString())
        }
    }
    fun install() = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER) && framing.install()
    fun onPageStarted() {
        for (request in requests.values.toList()) request.cancel()
        requests.clear()
        val account = boundAccount
        val tokens = indexOrders.toList()
        indexOrders.clear()
        if (account != null && tokens.isNotEmpty()) orderRetirement.launch {
            commands.withLock {
                runCatching { store?.takeIf { it.account == account }?.releaseIndexOrders(tokens) }
                    .onFailure { Log.w("AuthoredBridge", "could not release a retired index order", it) }
            }
        }
        boundAccount = null
        accountLifetime = null
        documentOwner = null
        framing.onDocumentStarted(); uploads.clear(); outputs.clear(); stagedImages.clear(); recentPick = null
        snapshot?.delete(); snapshot = null
        lease?.let { if (preparations.holdsLock(it)) preparations.unlock(it) }; lease = null
    }
    fun close() { setForeground(false); closed = true; unsubscribeAccount(); onPageStarted(); framing.close(); scope.cancel() }
    private fun admitted(): Boolean {
        val uri = Uri.parse(webView.url ?: return false)
        return router.isAppRoute(uri)
    }
    private fun current(message: OwnedWebMessage, account: UUID): Boolean =
        message.documentGeneration == framing.currentDocumentGeneration() && session.accountId() == account &&
            (accountLifetime ?: session.recentLifetime()) == session.recentLifetime()
    private fun binary(message: OwnedWebMessage, bytes: ByteArray) {
        if (bytes.size < 4 || bytes.size > maxOf(DIRECT_REQUEST_BYTES, imageLimits.getInt("bytes")) + 4100) return
        val size = ByteBuffer.wrap(bytes).getInt()
        if (size !in 1..4096 || bytes.size <= 4 + size) return
        val header = try { JSONObject(String(bytes, 4, size, Charsets.UTF_8)) } catch (_: Exception) { return }
        when (header.optString("op")) {
            "stage_image", "invoke_inline" -> message(message, header, bytes, 4 + size)
        }
    }

    private fun imageId(value: String): UUID = UUID.fromString(value).also {
        require(it.toString() == value && it.version() == 4 && it.variant() == 2)
    }

    private fun endCommand(token: String) {
        val held = lease ?: return
        if (held != token) return
        stagedImages.clear()
        lease = null
        preparations.unlock(held)
    }

    private fun requireLease(token: String) {
        val held = requireNotNull(lease)
        require(token == held && preparations.holdsLock(held))
    }

    private fun requireImageOwner(request: JSONObject, message: OwnedWebMessage, account: UUID) {
        require(boundAccount == account && documentOwner?.first?.replyProxy === message.replyProxy)
        require(request.getString("account_id") == account.toString() && current(message, account))
    }

    private fun requireImageDimensions(width: Int, height: Int) {
        val maximum = imageLimits.getInt("dimension")
        require(width in 1..maximum && height in 1..maximum && width * height <= imageLimits.getInt("pixels"))
    }

    private fun capturedImage(metadata: JSONObject, pixels: ByteArray?, retained: PickedOriginal? = null): AuthoredImage? {
        val id = imageId(metadata.getString("image_id"))
        val mime = ImageMime.parse(metadata.getString("mime"))
        val width = metadata.get("width") as Int
        val height = metadata.get("height") as Int
        requireImageDimensions(width, height)
        val length = pixels?.size ?: metadata.get("length") as Int
        require(length in 1..imageLimits.getInt("bytes"))
        val sha256 = metadata.getString("sha256")
        require(sha256Pattern.matches(sha256))
        val bytes = pixels ?: retained?.takeIf { it.sha256 == sha256 && it.bytes.size == length }?.bytes ?: return null
        return AuthoredImage(id, mime, width, height, sha256, bytes)
    }

    private suspend fun commitWithImages(request: JSONObject, message: OwnedWebMessage, account: UUID): JSONObject {
        requireLease(request.getString("lease"))
        val frame = request.getJSONObject("frame")
        val imageIds = frame.getJSONArray("image_ids")
        val ids = List(imageIds.length()) { imageId(imageIds.getString(it)) }
        val retained = recentPick
        val picked = if (request.has("picked_image")) {
            val claim = request.getJSONObject("picked_image")
            requireImageOwner(claim, message, account)
            require(ids.count { it.toString() == claim.getString("image_id") } == 1)
            capturedImage(claim, null, retained) ?: return JSONObject().put("kind", "picked_image_missing")
        } else null
        val images = ids.map { id -> picked?.takeIf { it.id == id } ?: stagedImages.getValue(id) }
        val result = local(message, account) { commit(frame, request.optJSONArray("literal_fields"), images) }
        if (picked != null && result.getString("kind") == "committed" && recentPick === retained) recentPick = null
        return result
    }

    private fun message(message: OwnedWebMessage, header: JSONObject? = null, body: ByteArray? = null, bodyOffset: Int = 0) {
        if (!admitted() || message.documentGeneration != framing.currentDocumentGeneration()) return
        val account = session.accountId() ?: return
        val lifetime = session.recentLifetime()
        if (boundAccount != null && boundAccount != account) return
        val frame = header ?: try { JSONObject(message.data) } catch (_: Exception) { return }
        val id = try { frame.getLong("id") } catch (_: Exception) { return }
        if (frame.optString("op") in setOf("cancel", "discard_transfer", "snapshot_cancel", "command_end")) {
            when (frame.getString("op")) {
                "command_end" -> endCommand(frame.getString("lease"))
                "cancel" -> requests.remove(frame.getLong("target_id"))?.cancel()
                "discard_transfer" -> { val transfer = frame.getString("transfer_id"); uploads.remove(transfer); outputs.remove(transfer) }
                "snapshot_cancel" -> { snapshot?.delete(); snapshot = null }
            }
            message.replyProxy.postMessage(JSONObject().put("id", id).put("ok", true).put("result", JSONObject()).toString())
            return
        }
        lateinit var job: Job
        job = scope.launch(start = CoroutineStart.LAZY) {
            try {
            var acquired: String? = null
            var remoteOperation = false
            val reply = try {
                val result = when (frame.getString("op")) {
                    "stage_image" -> {
                        requireImageOwner(frame, message, account)
                        requireLease(frame.getString("lease"))
                        val packet = requireNotNull(body)
                        require(packet.size - bodyOffset <= imageLimits.getInt("bytes"))
                        val image = requireNotNull(capturedImage(frame, packet.copyOfRange(bodyOffset, packet.size)))
                        stagedImages[image.id] = image
                        JSONObject()
                    }
                    "read_image" -> {
                        requireImageOwner(frame, message, account)
                        remoteOperation = true
                        val image = readImage(frame, message, account)
                        if (current(message, account) && image != null) {
                            message.replyProxy.postMessage(imageHeader(id, image.mime.value) + image.bytes)
                            return@launch
                        }
                        JSONObject.NULL
                    }
                    "pick_image" -> {
                        try {
                            pickImage(id, frame, message, account) ?: return@launch
                        } catch (_: CancellationException) { return@launch }
                    }
                    "begin" -> {
                        val size = frame.getInt("byte_count"); require(size in 0..(AUTHORED_TRANSFER_BYTES))
                        require(uploads.size < 8 && uploads.values.sumOf { it.first } + size <= AUTHORED_TRANSFER_BYTES)
                        uploads[frame.getString("transfer_id")] = size to ByteArrayOutputStream(); JSONObject()
                    }
                    "chunk" -> {
                        val bytes = Base64.decode(frame.getString("base64"), Base64.NO_WRAP)
                        require(bytes.size <= 24 * 1024)
                        val transfer = uploads[frame.getString("transfer_id")] ?: error("no authored upload")
                        val pending = transfer.second
                        require(frame.getInt("offset") == pending.size() && pending.size() + bytes.size <= transfer.first)
                        pending.write(bytes); JSONObject().put("next_offset", pending.size())
                    }
                    "invoke", "invoke_inline" -> {
                        val transferId = frame.getString("transfer_id")
                        val inlineRequest = frame.getString("op") == "invoke_inline"
                        val request = if (inlineRequest) {
                            require(body == null || !frame.has("base64"))
                            val bytes = body ?: Base64.decode(frame.getString("base64"), Base64.NO_WRAP)
                            val length = bytes.size - bodyOffset
                            require(length <= if (body == null) 24 * 1024 else DIRECT_REQUEST_BYTES)
                            require(uploads.size < 8 && uploads.values.sumOf { it.first } + length <= AUTHORED_TRANSFER_BYTES)
                            JSONObject(String(bytes, bodyOffset, length, Charsets.UTF_8))
                        } else {
                            val transfer = uploads[transferId] ?: error("no authored upload")
                            val pending = transfer.second
                            require(pending.size() == transfer.first); uploads.remove(transferId)
                            JSONObject(pending.toString("UTF-8"))
                        }
                        val operation = request.getString("op")
                        if (operation in imageOperations) requireImageOwner(request, message, account)
                        if (operation == "hello") {
                            if (request.opt("local_revision") != LOCAL_PROTOCOL_REVISION || request.opt("wire_revision") != BuildConfig.NEXUS_WIRE || request.opt("format_revision") != AUTHORED_FORMAT_REVISION)
                                throw NexusOriginError(426, "E_WIRE_MISMATCH")
                            require(request.has("account_id"))
                            if (!request.isNull("account_id") && request.getString("account_id") != account.toString())
                                throw NexusOriginError(403, "E_ACCOUNT_MISMATCH")
                        }
                        val query = if (operation == "query") request.optJSONObject("query") else null
                        val indexKind = query?.optString("kind")
                        val order = if (isCapturedIndexKind(indexKind)) query?.optJSONObject("at") else null
                        val indexField = if (isWorkRegisterKind(indexKind)) "work_index" else indexKind
                        val token = order?.takeIf { it.has("token") }?.getString("token")
                        val orderOperation = order?.optString("kind")
                        if (token != null) when (orderOperation) {
                            "retain" -> indexOrders.add(token)
                            "held", "successor", "landing", "release" -> require(token in indexOrders)
                        }
                        remoteOperation = operation in remoteOperations
                        if (remoteOperation) local(message, account) { requireWriting() }
                        if (remoteOperation && foreground && session.remoteAdmission == "Unavailable") {
                            // The foreground sync retry owns reachability retry too: a server
                            // can recover without Android announcing a network change.
                            session.checkSession()
                            require(current(message, account))
                        }
                        val result = when (operation) {
                            "command_begin" -> {
                                val token = UUID.fromString(request.getString("lease")).toString()
                                preparations.lock(token)
                                if (!current(message, account)) { preparations.unlock(token); error("retired authored document") }
                                lease = token
                                acquired = token
                                val part = if (request.has("selection")) local(message, account) { readSnapshot(request) } else JSONObject()
                                part.put("lease", token)
                            }
                            "commit" -> commitWithImages(request, message, account)
                            "image_upload" -> {
                                remoteOperation = true
                                uploadImage(if (request.isNull("after")) "" else request.getString("after"), message, account)
                            }
                            "export_images" -> exportImages(message, account)
                            "resume_image_recovery" -> {
                                local(message, account) { setImageRecovery(false) }
                                JSONObject()
                            }
                            "snapshot" -> {
                                val file = withContext(Dispatchers.IO) {
                                    val staged = try { File.createTempFile("authored-snapshot-", ".ndjson", context.cacheDir) } catch (error: java.io.IOException) { throw AuthoredStorageError(error) }
                                    try {
                                        val fileOutput = try { staged.outputStream() } catch (error: java.io.IOException) { throw AuthoredStorageError(error) }
                                        val destination = object : java.io.OutputStream() {
                                            override fun write(value: Int) { try { fileOutput.write(value) } catch (error: java.io.IOException) { throw AuthoredStorageError(error) } }
                                            override fun write(bytes: ByteArray, offset: Int, count: Int) { try { fileOutput.write(bytes, offset, count) } catch (error: java.io.IOException) { throw AuthoredStorageError(error) } }
                                            override fun close() { try { fileOutput.close() } catch (error: java.io.IOException) { throw AuthoredStorageError(error) } }
                                        }
                                        destination.use { origin.authoredSnapshot(account, it) }; staged
                                    } catch (error: Exception) { staged.delete(); throw error }
                                }
                                if (!current(message, account)) { file.delete(); error("retired authored snapshot") }
                                snapshot?.delete(); snapshot = file
                                JSONObject().put("byte_count", file.length())
                            }
                            "register", "push", "pull", "scope_inputs", "scope_text_remote" -> withContext(Dispatchers.IO) { dispatch(null, request, message, account) }
                            else -> local(message, account) {
                                if (operation in replicationWrites) requireWriting()
                                dispatch(this, request, message, account)
                            }
                        }
                        require(current(message, account) && session.recentLifetime() == lifetime)
                        if (token != null && (orderOperation == "release" || orderOperation == "retain" &&
                                result.optJSONObject(indexField)?.optString("kind") == "changed")) indexOrders.remove(token)
                        if (operation == "hello") {
                            if (boundAccount != account || accountLifetime != lifetime || documentOwner?.first?.replyProxy !== message.replyProxy) recentPick = null
                            boundAccount = account; accountLifetime = lifetime; documentOwner = message to account
                            result.put("local_revision", LOCAL_PROTOCOL_REVISION).put("wire_revision", BuildConfig.NEXUS_WIRE)
                                .put("foreground", foreground).put("foreground_revision", foregroundRevision.toString())
                        }
                        val bytes = result.toString().toByteArray(Charsets.UTF_8)
                        require(bytes.size <= AUTHORED_TRANSFER_BYTES && outputs.size < 8)
                        if (inlineRequest && bytes.size <= 24 * 1024) {
                            JSONObject().put("kind", "inline").put("byte_count", bytes.size).put("base64", Base64.encodeToString(bytes, Base64.NO_WRAP))
                        } else {
                            outputs[transferId] = bytes
                            JSONObject().put("byte_count", bytes.size).also { if (inlineRequest) it.put("kind", "transfer") }
                        }
                    }
                    "read" -> {
                        val transferId = frame.getString("transfer_id")
                        val bytes = outputs[transferId] ?: error("no authored result")
                        val offset = frame.getInt("offset"); require(offset in 0..bytes.size)
                        val end = minOf(bytes.size, offset + 24 * 1024)
                        JSONObject().put("base64", Base64.encodeToString(bytes.copyOfRange(offset, end), Base64.NO_WRAP)).put("next_offset", end).also { if (end == bytes.size) outputs.remove(transferId) }
                    }
                    "snapshot_chunk" -> {
                        val file = snapshot ?: error("no authored snapshot")
                        val offset = frame.getLong("offset"); require(offset in 0..file.length())
                        val bytes = withContext(Dispatchers.IO) {
                            java.io.RandomAccessFile(file, "r").use { input -> input.seek(offset); ByteArray(minOf(24 * 1024L, file.length() - offset).toInt()).also { input.readFully(it) } }
                        }
                        require(current(message, account))
                        val done = offset + bytes.size == file.length()
                        JSONObject().put("base64", Base64.encodeToString(bytes, Base64.NO_WRAP)).put("next_offset", offset + bytes.size).put("done", done).also { if (done && snapshot === file) { file.delete(); snapshot = null } }
                    }
                    else -> error("unknown authored frame")
                }
                JSONObject().put("ok", true).put("result", result)
            } catch (error: Exception) {
                acquired?.let(::endCommand)
                val code = when {
                    error is NexusOriginError -> error.code ?: JSONObject.NULL
                    error is app.nexus.android.LocalStateError -> error.code
                    error is AuthoredStorageError || error is androidx.sqlite.SQLiteException || error is java.io.IOException && !remoteOperation -> "E_AUTHORED_LOCAL"
                    else -> "E_AUTHORED"
                }
                val status = when (error) {
                    is NexusOriginError -> error.status
                    is NexusNetworkError -> if (error.cause is java.io.InterruptedIOException) 504 else 0
                    else -> 500
                }
                JSONObject().put("ok", false).put("error", JSONObject().put("message", error.message ?: "couldn’t save on this device").put("code", code).put("status", status))
            }
            if (current(message, account) && session.recentLifetime() == lifetime)
                message.replyProxy.postMessage(reply.put("id", id).toString())
            } finally { if (requests[id] === job) requests.remove(id) }
        }
        requests[id] = job; job.start()
    }
    private suspend fun <T> local(message: OwnedWebMessage, account: UUID, work: suspend AuthoredStore.() -> T): T =
        commands.withLock {
            withContext(Dispatchers.IO) {
                require(current(message, account))
                bound(context, account).work()
            }
        }

    private fun imageHeader(id: Long, mime: String, pickedSha256: String? = null): ByteArray {
        val fields = JSONObject().put("id", id).put("mime", mime)
        if (pickedSha256 != null) fields.put("sha256", pickedSha256)
        val metadata = fields.toString().toByteArray()
        return ByteBuffer.allocate(4 + metadata.size).putInt(metadata.size).put(metadata).array()
    }

    private suspend fun pickImage(id: Long, frame: JSONObject, message: OwnedWebMessage, account: UUID): JSONObject? {
        requireImageOwner(frame, message, account)
        val lifetime = session.recentLifetime()
        val uri = requireNotNull(chooseNoteImage).invoke()
        requireImageOwner(frame, message, account)
        require(session.recentLifetime() == lifetime)
        if (uri == null) return JSONObject().put("kind", "cancelled")
        var refusal = "too_large"
        val picked = try { readPickedImage(id, uri) } catch (_: Exception) { refusal = "malformed"; null }
        currentCoroutineContext().ensureActive()
        requireImageOwner(frame, message, account)
        require(session.recentLifetime() == lifetime)
        if (picked == null) return JSONObject().put("kind", "refused").put("reason", refusal)
        val (original, packet) = picked
        recentPick = original
        message.replyProxy.postMessage(packet)
        return null
    }

    /** Keep the raw original for a later lease. Null means the first byte over the limit was present. */
    private suspend fun readPickedImage(id: Long, uri: Uri): Pair<PickedOriginal, ByteArray>? = withContext(Dispatchers.IO) {
        require(uri.scheme == ContentResolver.SCHEME_CONTENT)
        val resolver = context.contentResolver
        val limit = imageLimits.getInt("bytes")
        suspendCancellableCoroutine { continuation ->
            val cancellation = CancellationSignal()
            val opened = AtomicReference<InputStream?>()
            continuation.invokeOnCancellation {
                Dispatchers.IO.dispatch(EmptyCoroutineContext) {
                    val input = opened.getAndSet(null)
                    if (input == null) cancellation.cancel()
                    else try { input.close() } catch (_: IOException) {}
                }
            }
            try {
                continuation.context.ensureActive()
                val descriptor = resolver.openAssetFileDescriptor(uri, "r", cancellation) ?: throw IOException("unreadable image")
                val input = try {
                    continuation.context.ensureActive()
                    descriptor.createInputStream()
                } catch (error: Throwable) {
                    descriptor.close()
                    throw error
                }
                // The auto-close stream owns the descriptor from here.
                opened.set(input)
                val bytes = try {
                    val buffer = ByteArray(limit)
                    var offset = 0
                    while (offset < buffer.size) {
                        continuation.context.ensureActive()
                        val count = input.read(buffer, offset, minOf(64 * 1024, buffer.size - offset))
                        if (count < 0) break
                        if (count == 0) throw IOException("empty provider read")
                        offset += count
                    }
                    continuation.context.ensureActive()
                    when {
                        offset == 0 -> throw IOException("empty image")
                        offset < buffer.size -> buffer.copyOf(offset)
                        input.read() < 0 -> buffer
                        else -> null
                    }
                } finally { opened.getAndSet(null)?.close() }
                val picked = bytes?.let {
                    continuation.context.ensureActive()
                    val original = PickedOriginal(imageHash(it), it)
                    original to (imageHeader(id, "application/octet-stream", original.sha256) + it)
                }
                continuation.resumeWith(Result.success(picked))
            } catch (error: Exception) {
                continuation.resumeWith(Result.failure(error))
            }
        }
    }

    private suspend fun readImage(frame: JSONObject, message: OwnedWebMessage, account: UUID): AuthoredImage? {
        val id = imageId(frame.getString("image_id"))
        val width = frame.getInt("width")
        val height = frame.getInt("height")
        val sha256 = frame.getString("sha256")
        requireImageDimensions(width, height)
        require(sha256Pattern.matches(sha256))
        val (existing, frozen, epoch) = local(message, account) { Triple(image(id), imageRecoveryFrozen(), imageRecoveryEpoch) }
        if (existing != null || frozen || !foreground)
            return existing?.takeIf { it.sha256 == sha256 && it.width == width && it.height == height }
        if (session.remoteAdmission == "Unavailable") session.checkSession()
        require(current(message, account))
        val image = withContext(Dispatchers.IO) {
            origin.getAuthoredImage(account, id, width, height, sha256, imageLimits.getInt("bytes"))
        }
            ?: return null
        return local(message, account) {
            if (epoch != imageRecoveryEpoch) null
            else cacheImage(image).takeIf { it.sha256 == sha256 && it.width == width && it.height == height }
        }
    }

    private suspend fun uploadImage(after: String, message: OwnedWebMessage, account: UUID): JSONObject {
        val (image, epoch) = local(message, account) {
            if (!foreground || imageRecoveryFrozen()) null else nextImage(after)?.let { it to imageRecoveryEpoch }
        } ?: return JSONObject().put("id", JSONObject.NULL).put("state", "idle")
        if (session.remoteAdmission == "Unavailable") session.checkSession()
        require(current(message, account))
        val refusal = try {
            withContext(Dispatchers.IO) { origin.putAuthoredImage(account, image) }
            null
        } catch (error: NexusOriginError) {
            if (error.code != "E_AUTHORED_IMAGE_CONFLICT" && error.status !in setOf(413, 415, 422)) {
                if (error.status in setOf(401, 403, 426)) throw error
                return JSONObject().put("id", image.id.toString()).put("state", "retry")
            }
            error.code ?: "HTTP_${error.status}"
        } catch (_: IOException) {
            return JSONObject().put("id", image.id.toString()).put("state", "retry")
        }
        val state = local(message, account) {
            if (epoch != imageRecoveryEpoch) "retry"
            else {
                settleImage(image.id, refusal)
                if (refusal == null) "confirmed" else "refused"
            }
        }
        return JSONObject().put("id", image.id.toString()).put("state", state)
    }

    private suspend fun exportImages(message: OwnedWebMessage, account: UUID): JSONObject {
        val choose = requireNotNull(chooseImageArchive)
        val epoch = local(message, account) { setImageRecovery(true); imageRecoveryEpoch }
        val destination = choose() ?: return JSONObject().put("cancelled", true)
        local(message, account) {
            require(epoch == imageRecoveryEpoch && imageRecoveryFrozen())
            val output = context.contentResolver.openOutputStream(destination, "wt")
                ?: throw IOException("couldn’t open the recovery archive")
            output.buffered().use(::exportImages)
        }
        return JSONObject()
    }

    private suspend fun dispatch(store: AuthoredStore?, request: JSONObject, message: OwnedWebMessage, account: UUID): JSONObject {
        require(current(message, account))
        return when (request.getString("op")) {
            "hello", "replica" -> store!!.replica()
            "device_rows" -> JSONObject().put("rows", store!!.deviceRows(request))
            "device_change" -> JSONObject().put("changed", store!!.deviceChange(request))
            "read_snapshot" -> store!!.readSnapshot(request)
            "states" -> store!!.states(request.getJSONObject("selection"))
            "query" -> store!!.query(request.getJSONObject("query"), request.getJSONArray("plans"))
            "outline_read" -> store!!.outlineRead(request)
            "literal_inputs" -> store!!.literalInputs()
            "literal_piece" -> store!!.literalPiece(request)
            "literal_install" -> { store!!.literalInstall(request); JSONObject() }
            "literal_part" -> JSONObject().put("accepted", store!!.literalPart(request))
            "search_read" -> store!!.searchRead(request.getJSONArray("params"), request.getString("plan_key"))
            "search_match" -> store!!.searchMatch(request.getString("text"), request.getString("expression"))
            "scope_progress" -> store!!.scopeProgress()
            "scope_refs" -> store!!.scopeRefs(if (request.isNull("after")) null else request.getString("after"))
            "scope_repair_refs" -> store!!.scopeRepairRefs(request.getJSONArray("refs"))
            "scope_needs_repair" -> store!!.scopeNeedsRepair()
            "scope_reset" -> { store!!.scopeReset(request.getString("revision"), request.getBoolean("repair")); JSONObject() }
            "scope_revoke" -> JSONObject().put("changed", store!!.scopeRevoke(request.getJSONArray("refs")))
            "scope_metadata" -> JSONObject().put("accepted", store!!.scopeMetadata(request.getJSONObject("page"), if (request.isNull("requested_cursor")) null else request.getString("requested_cursor")))
            "scope_text" -> JSONObject().put("accepted", store!!.scopeText(request.getJSONObject("page"), if (request.isNull("requested_cursor")) null else request.getString("requested_cursor")))
            "scope_reuse" -> JSONObject().put("accepted", store!!.scopeReuse(request.getString("revision"), request.getString("reading_ref")))
            "scope_normalization_next" -> store!!.scopeNormalizationNext(request.getString("revision"), request.getString("reading_ref"))
            "scope_normalization_read" -> store!!.scopeNormalizationRead(request)
            "scope_normalization_observation" -> store!!.scopeNormalizationObservation(request)
            "scope_normalization_reset" -> { store!!.scopeNormalizationReset(request); JSONObject() }
            "scope_normalized" -> JSONObject().put("accepted", store!!.scopeNormalized(request))
            "scope_text_complete" -> JSONObject().put("accepted", store!!.scopeTextComplete(request.getString("revision"), request.getString("reading_ref")))
            "scope_publish" -> JSONObject().put("accepted", store!!.scopePublish(request.getString("revision"), request.getString("expected_store_revision")))
            "image_debt" -> store!!.imageDebt()
            "image_recovery_state" -> JSONObject().put("frozen", store!!.imageRecoveryFrozen())
            "retry_refused_images" -> JSONObject().put("queued", store!!.retryRefusedImages())
            "uploaded" -> JSONObject().put("uploaded", store!!.uploaded(request))
            "has_pending" -> JSONObject().put("pending", store!!.hasPending())
            "pending" -> JSONObject().put("changes", store!!.pending())
            "acknowledge" -> JSONObject().put("pending", store!!.acknowledge(request))
            "apply_remote" -> store!!.applyRemote(request)
            "reset_provisioning" -> { store!!.resetProvisioning(); JSONObject() }
            "stage" -> { store!!.stage(request.getJSONObject("states"), request.optJSONArray("literal_fields")); JSONObject() }
            "finish_provisioning" -> { store!!.finishProvisioning(request.getString("cursor"), request.getJSONObject("counts"), request.getString("lamport")); JSONObject() }
            "register" -> JSONObject().put("data", origin.authoredRegister(account, request.getJSONObject("body")))
            "push" -> JSONObject().put("data", origin.authoredPush(account, request.getJSONObject("body")))
            "pull" -> JSONObject().put("data", origin.authoredPull(account, request.getString("after")))
            "scope_inputs" -> JSONObject().put("data", origin.authoredScopeInputs(account, request.getJSONObject("body")))
            "scope_text_remote" -> JSONObject().put("data", origin.authoredScopeText(account, request.getJSONObject("body")))
            else -> error("unknown authored operation")
        }
    }
    companion object {
        private var foregroundOwner: AuthoredBridge? = null
        private val preparations = Mutex()
        private val commands = Mutex()
        private val orderRetirement = CoroutineScope(SupervisorJob() + Dispatchers.IO)
        private var store: AuthoredStore? = null
        private fun bound(context: android.content.Context, account: UUID): AuthoredStore {
            val current = store
            if (current?.account == account) return current
            current?.close()
            return AuthoredStore(context, account).also { store = it }
        }
        suspend fun <T> retire(context: android.content.Context, account: UUID?, discard: Boolean, start: () -> T): T =
            preparations.withLock {
                commands.withLock {
                    withContext(Dispatchers.IO) {
                        if (account != null && context.filesDir.resolve("authored/$account.sqlite3").exists()) {
                            val store = bound(context, account)
                            store.requireWriting()
                            val images = store.imageDebt()
                            if (!discard && (store.hasPending() || store.hasUnsettledDeviceWork() ||
                                    images.getBoolean("owed") || images.getBoolean("refused")))
                                throw app.nexus.android.LocalStateError("E_AUTHORED_PENDING", "sync pending changes or deliberately discard them before signing out")
                        }
                        start()
                    }
                }
            }
        suspend fun purge(context: android.content.Context) = commands.withLock {
            withContext(Dispatchers.IO) {
                store?.close(); store = null
                context.cacheDir.listFiles { file -> file.name.startsWith("authored-snapshot-") }?.forEach { file -> if (!file.delete()) throw java.io.IOException("authored snapshot staging data could not be removed") }
                val directory = context.filesDir.resolve("authored")
                if (directory.exists() && !directory.deleteRecursively()) throw java.io.IOException("authored account data could not be removed")
            }
        }
    }
}
