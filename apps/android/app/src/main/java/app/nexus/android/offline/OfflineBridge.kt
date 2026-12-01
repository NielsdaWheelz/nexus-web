package app.nexus.android.offline

import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import app.nexus.android.BuildConfig
import app.nexus.android.DeviceSession
import app.nexus.android.LocalStateError
import app.nexus.android.webkit.OwnedOriginWebMessage
import app.nexus.android.webkit.OwnedWebMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.util.UUID

/**
 * nexusLocalContent carries bounded commands and revision invalidations, never
 * documents or the download index. Intent/state commits run on IO. The exact
 * account/document owns each result; push precedes its causal receipt.
 */
internal class OfflineBridge(
    private val webView: WebView,
    private val store: OfflineStore,
) {
    private val context = webView.context.applicationContext
    private val router = app.nexus.android.AppRouter(context, DeviceSession.get(context))
    private val framing = OwnedOriginWebMessage(webView, "nexusLocalContent",
        BuildConfig.NEXUS_BASE_URL, ::onMessage)
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val commands = Mutex()
    private var subscriber: JavaScriptReplyProxy? = null
    private var subscriberAccount: UUID? = null
    private val leases = java.util.concurrent.ConcurrentHashMap<UUID, Long>()
    private val unsubscribe = store.addListener { webView.post {
        if (subscriberAccount != store.account || subscriberAccount != DeviceSession.current()?.accountId()) {
            val old = subscriber
            val retired = leases.keys.toList()
            if (retired.isNotEmpty()) old?.postMessage(JSONObject().put("revision", store.revision.toString())
                .put("retired_leases", org.json.JSONArray(retired.map(UUID::toString))).toString())
            subscriber = null
            subscriberAccount = null
            retireDocument()
        } else push()
    } }
    private val unsubscribeDevice = DeviceSession.get(context).subscribe {
        if (subscriberAccount != DeviceSession.current()?.accountId()) {
            subscriber = null; subscriberAccount = null
            retireDocument()
        }
    }

    fun install(): Boolean = framing.install()

    fun onPageStarted() {
        framing.onDocumentStarted()
        subscriber = null; subscriberAccount = null
        retireDocument()
    }

    private fun retireDocument() {
        val ids = leases.keys.toList()
        ids.forEach(leases::remove)
        if (ids.isNotEmpty()) scope.launch(NonCancellable + Dispatchers.IO) { ids.forEach(store.pins::release) }
    }

    fun close() {
        unsubscribe(); unsubscribeDevice()
        onPageStarted()
        scope.cancel(); framing.close()
    }

    private fun push() {
        val retired = leases.keys.filter { !store.pins.held(it) }
        val push = JSONObject().put("revision", store.revision.toString())
        if (retired.isNotEmpty()) {
            retired.forEach(leases::remove)
            push.put("retired_leases", org.json.JSONArray(retired.map(UUID::toString)))
        }
        subscriber?.postMessage(push.toString())
    }

    private fun onMessage(message: OwnedWebMessage) {
        if (message.documentGeneration != framing.currentDocumentGeneration() || webView.url?.let { router.isAppRoute(android.net.Uri.parse(it)) } != true) return
        var id: Any = JSONObject.NULL
        try {
            val request = JSONObject(message.data)
            id = request.get("id")
            require(id is String || id is Number)
            val op = request.text("op")
            validateFrame(request, op)
            val session = DeviceSession.get(context)
            val lifetime = session.recentLifetime()
            val owner = session.accountId()
            if (owner == null || op != "hello" && owner != store.account) {
                message.replyProxy.postMessage(failure("NotConnected").put("id", id).toString())
                return
            }
            val requestId = id
            scope.launch {
                commands.withLock {
                    if (!current(message, owner, lifetime, op == "hello")) return@withLock
                    val result = try {
                        if (op == "hello") {
                            subscriber = message.replyProxy; subscriberAccount = owner
                        }
                        withContext(Dispatchers.IO) { store.initialize(); dispatch(request, owner, message.documentGeneration) }
                    } catch (error: LocalStateError) { failure(error.code) }
                    catch (_: IOException) {
                        // justify-ignore-error: failed durable mutation grants no success receipt.
                        failure("Storage")
                    } catch (_: IllegalArgumentException) {
                        // justify-ignore-error: invalid semantic input is refused without mutation.
                        failure("Invalid")
                    } catch (_: JSONException) {
                        // justify-ignore-error: malformed command fields are refused.
                        failure("Invalid")
                    }
                    if (!current(message, owner, lifetime, op == "hello")) {
                        withContext(Dispatchers.IO) { leases.entries.filter { it.value == message.documentGeneration }.forEach {
                            leases.remove(it.key); store.pins.release(it.key)
                        } }
                        return@withLock
                    }
                    push()
                    if (result.getBoolean("ok")) result.put("revision", store.revision.toString())
                    message.replyProxy.postMessage(result.put("id", requestId).toString())
                }
            }
        } catch (_: JSONException) {
            // justify-ignore-error: invalid framing never reaches a mutation.
            message.replyProxy.postMessage(failure("Invalid").put("id", id).toString())
        } catch (_: IllegalArgumentException) {
            // justify-ignore-error: as above, for a bad id, kind, policy or choice.
            message.replyProxy.postMessage(failure("Invalid").put("id", id).toString())
        }
    }

    private fun current(message: OwnedWebMessage, owner: UUID, lifetime: Long, detached: Boolean): Boolean =
        message.documentGeneration == framing.currentDocumentGeneration() &&
            (detached || owner == store.account) && owner == DeviceSession.current()?.accountId() &&
            lifetime == DeviceSession.current()?.recentLifetime()

    private fun dispatch(request: JSONObject, owner: UUID, generation: Long): JSONObject {
        val op = request.text("op")
        if (op == "hello") {
            if (owner == store.account) OfflineJobs.scheduleSync(context)
            return JSONObject().put("ok", true)
        }
        var policyChanged = false
        val result = store.command(owner) {
            when (op) {
                "hello" -> Unit
                "policy" -> {
                    val next = Policy.valueOf(request.text("value"))
                    policyChanged = store.policy != next
                    store.policy = next
                }
                "pin" -> store.pins.pin(request.text("ref"), request.text("selection"), request.text("title"))
                "unpin", "retry_pin" -> store.pins.remove(request.text("ref"), request.text("selection"), request.text("intent_id"), op == "retry_pin")
                "check_pins" -> Unit
                "lease" -> {
                    val id = UUID.fromString(request.text("lease_id"))
                    if (!store.pins.lease(request.text("ref"), request.text("selection"), request.text("edition"), id) { generation == framing.currentDocumentGeneration() })
                        return@command failure("NotFound")
                    leases[id] = generation
                }
                "release" -> {
                    val id = UUID.fromString(request.text("lease_id"))
                    if (leases.remove(id, generation)) store.pins.release(id)
                }
                else -> return@command failure("Invalid")
            }
            JSONObject().put("ok", true)
        }
        if (result.optBoolean("ok")) when (op) {
            "pin", "retry_pin" -> OfflineJobs.scheduleSync(context, userRequested = true)
            "check_pins" -> OfflineJobs.scheduleSync(context)
            "policy" -> OfflineJobs.schedule(context, policyChanged = policyChanged)
        }
        return result
    }

    private fun validateFrame(request: JSONObject, op: String) {
        val fields = when (op) {
            "hello", "check_pins" -> emptySet()
            "pin" -> setOf("ref", "selection", "title")
            "unpin", "retry_pin" -> setOf("ref", "selection", "intent_id")
            "lease" -> setOf("ref", "selection", "edition", "lease_id")
            "release" -> setOf("lease_id")
            "policy" -> setOf("value")
            else -> throw IllegalArgumentException("operation")
        }
        require(request.keys().asSequence().toSet() == fields + setOf("id", "op"))
    }

    private fun failure(code: String): JSONObject = JSONObject().put("ok", false).put("error", code)
}

private fun JSONObject.text(key: String): String = get(key).also { require(it is String) } as String
