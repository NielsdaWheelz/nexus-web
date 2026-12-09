package app.nexus.android.authored

import android.net.Uri
import android.util.Base64
import android.util.Log
import android.webkit.WebView
import app.nexus.android.AppRouter
import app.nexus.android.BuildConfig
import app.nexus.android.DeviceSession
import app.nexus.android.NexusOriginClient
import app.nexus.android.NexusOriginError
import app.nexus.android.NexusNetworkError
import app.nexus.android.webkit.OwnedOriginWebMessage
import app.nexus.android.webkit.OwnedWebMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID

/** Closed authored operations only. Frames reuse 24-kib raw chunks; renderer
 * inputs never select an account, file, URL or SQL. Source mainframes and all
 * subframes are excluded. The native account authority fences every callback.
 * The process-wide preparation mutex spans the JS preparation and exact local
 * settlement. Retirement releases its document lease; an already admitted SQL
 * operation still finishes under the commands mutex before a new owner can read
 * its source clock. Main-thread adoption rechecks document generation. Same-account
 * remote admission and foreground publication do not reopen local writing. */
private class AuthoredStorageError(cause: java.io.IOException) : java.io.IOException("couldn’t prepare notes on this device", cause)

private const val LOCAL_PROTOCOL_REVISION = 1

internal class AuthoredBridge(private val webView: WebView, private val session: DeviceSession) {
    private val context = webView.context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val framing = OwnedOriginWebMessage(webView, "nexusAuthored", BuildConfig.NEXUS_BASE_URL, ::message)
    private val router = AppRouter(context, session)
    private val origin = NexusOriginClient()
    private val requests = mutableMapOf<Long, Job>()
    private val uploads = mutableMapOf<String, Pair<Int, ByteArrayOutputStream>>()
    private val outputs = mutableMapOf<String, ByteArray>()
    private val indexOrders = mutableSetOf<String>()
    private var snapshot: File? = null
    private var lease: String? = null
    private var documentOwner: Pair<OwnedWebMessage, UUID>? = null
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
    fun install() = framing.install()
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
        documentOwner = null
        framing.onDocumentStarted(); uploads.clear(); outputs.clear()
        snapshot?.delete(); snapshot = null
        lease?.let { if (preparations.holdsLock(it)) preparations.unlock(it) }; lease = null
    }
    fun close() { setForeground(false); closed = true; unsubscribeAccount(); onPageStarted(); framing.close(); scope.cancel() }
    private fun admitted(): Boolean {
        val uri = Uri.parse(webView.url ?: return false)
        return router.isAppRoute(uri)
    }
    private fun current(message: OwnedWebMessage, account: UUID): Boolean = message.documentGeneration == framing.currentDocumentGeneration() && session.accountId() == account
    private fun message(message: OwnedWebMessage) {
        if (!admitted() || message.documentGeneration != framing.currentDocumentGeneration()) return
        val account = session.accountId() ?: return
        if (boundAccount != null && boundAccount != account) return
        val frame = try { JSONObject(message.data) } catch (_: Exception) { return }
        val id = try { frame.getLong("id") } catch (_: Exception) { return }
        if (frame.optString("op") in setOf("cancel", "discard_transfer", "snapshot_cancel")) {
            when (frame.getString("op")) {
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
            var remoteOperation = false
            val reply = try {
                val result = when (frame.getString("op")) {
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
                            val bytes = Base64.decode(frame.getString("base64"), Base64.NO_WRAP)
                            require(bytes.size <= 24 * 1024)
                            require(uploads.size < 8 && uploads.values.sumOf { it.first } + bytes.size <= AUTHORED_TRANSFER_BYTES)
                            JSONObject(String(bytes, Charsets.UTF_8))
                        } else {
                            val transfer = uploads[transferId] ?: error("no authored upload")
                            val pending = transfer.second
                            require(pending.size() == transfer.first); uploads.remove(transferId)
                            JSONObject(pending.toString("UTF-8"))
                        }
                        val operation = request.getString("op")
                        if (operation == "hello") {
                            if (request.opt("local_revision") != LOCAL_PROTOCOL_REVISION || request.opt("wire_revision") != BuildConfig.NEXUS_WIRE || request.opt("format_revision") != AUTHORED_FORMAT_REVISION)
                                throw NexusOriginError(426, "E_WIRE_MISMATCH")
                            require(request.has("account_id"))
                            if (!request.isNull("account_id") && request.getString("account_id") != account.toString())
                                throw NexusOriginError(403, "E_ACCOUNT_MISMATCH")
                        }
                        val query = if (operation == "query") request.optJSONObject("query") else null
                        val indexKind = query?.optString("kind")
                        val order = if (indexKind in listOf("page_register", "habits", "mentions", "work_pending", "work_completed"))
                            query?.optJSONObject("at") else null
                        val indexField = if (indexKind == "work_pending" || indexKind == "work_completed") "work_index" else indexKind
                        val token = order?.takeIf { it.has("token") }?.getString("token")
                        val orderOperation = order?.optString("kind")
                        if (token != null) when (orderOperation) {
                            "retain" -> indexOrders.add(token)
                            "held", "successor", "landing", "release" -> require(token in indexOrders)
                        }
                        remoteOperation = operation in setOf("register", "push", "pull", "snapshot", "scope_inputs", "scope_text_remote")
                        if (remoteOperation && foreground && session.remoteAdmission == "Unavailable") {
                            // The foreground sync retry owns reachability retry too: a server
                            // can recover without Android announcing a network change.
                            session.checkSession()
                            require(current(message, account))
                        }
                        val result = when (operation) {
                            "command_begin" -> {
                                val token = UUID.randomUUID().toString()
                                preparations.lock(token)
                                if (!current(message, account)) { preparations.unlock(token); error("retired authored document") }
                                lease = token
                                JSONObject().put("lease", token)
                            }
                            "command_end" -> { if (lease == request.getString("lease")) { lease?.let { if (preparations.holdsLock(it)) preparations.unlock(it) }; lease = null }; JSONObject() }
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
                            else -> commands.withLock {
                                require(current(message, account))
                                withContext(Dispatchers.IO) { dispatch(bound(context, account), request, message, account) }
                            }
                        }
                        require(current(message, account))
                        if (token != null && (orderOperation == "release" || orderOperation == "retain" &&
                                result.optJSONObject(indexField)?.optString("kind") == "changed")) indexOrders.remove(token)
                        if (operation == "hello") { boundAccount = account; documentOwner = message to account; result.put("local_revision", LOCAL_PROTOCOL_REVISION).put("wire_revision", BuildConfig.NEXUS_WIRE).put("foreground", foreground).put("foreground_revision", foregroundRevision.toString()) }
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
                val code = when {
                    error is NexusOriginError -> error.code ?: JSONObject.NULL
                    error is app.nexus.android.LocalStateError && error.code == "E_AUTHORED_UPGRADE_PENDING" -> error.code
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
            if (current(message, account)) message.replyProxy.postMessage(reply.put("id", id).toString())
            } finally { if (requests[id] === job) requests.remove(id) }
        }
        requests[id] = job; job.start()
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
            "commit" -> { require(lease != null && lease == request.getString("lease") && preparations.holdsLock(lease!!)); store!!.commit(request.getJSONObject("frame"), request.optJSONArray("literal_fields")) }
            "uploaded" -> JSONObject().put("uploaded", store!!.uploaded(request))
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
        suspend fun requireDrained(context: android.content.Context, account: UUID) = commands.withLock {
            withContext(Dispatchers.IO) {
                if (context.filesDir.resolve("authored/$account.sqlite3").exists()) {
                    val store = bound(context,account)
                    if (store.hasPending() || store.hasUnsettledDeviceWork())
                        throw app.nexus.android.LocalStateError("E_AUTHORED_PENDING", "sync pending changes or deliberately discard them before signing out")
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
