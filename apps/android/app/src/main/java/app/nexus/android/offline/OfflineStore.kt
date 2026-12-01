package app.nexus.android.offline

import android.content.Context
import android.system.Os
import android.system.OsConstants
import androidx.core.util.AtomicFile
import app.nexus.android.DeviceSession
import app.nexus.android.LocalStateError
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.io.InputStream
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList

internal enum class Policy { UnmeteredOnly, AnyConnected }
internal const val AUDIO = "podcast_episode"
internal const val RESERVE_BYTES = 512L * 1024 * 1024
/** Pins one immutable recording and its capture. Pause retains the lease; close is idempotent. */
internal class EpisodeLease(
    val packageId: UUID,
    val audioFile: File,
    val rendition: JSONObject,
    val playbackBaseline: JSONObject,
    val artworkFile: File?,
    val audioDurationMs: Long?,
    val isAuthorized: () -> Boolean,
    private val release: () -> Unit,
) : AutoCloseable {
    private var closed = false
    @Synchronized override fun close() {
        if (!closed) { release(); closed = true }
    }
}

/** One account, one atomically published index. Verified member bytes live beside that index.
 * The pre-cut index and files remain private to the importer until their owners attest recovery. */
internal class OfflineStore private constructor(private val context: Context) {
    companion object {
        @Volatile private var instance: OfflineStore? = null
        fun get(context: Context) = instance ?: synchronized(this) {
            instance ?: OfflineStore(context.applicationContext).also { instance = it }
        }
    }
    private val root = File(context.filesDir, "offline")
    private val index = AtomicFile(File(root,"state.json"))
    private val lock = Any()
    private val listeners = CopyOnWriteArrayList<() -> Unit>()
    private var loaded = false
    private var error: IOException? = null
    private var state = empty()
    private var revisionValue = 1L
    val revision get() = synchronized(lock) { revisionValue }
    val account get() = synchronized(lock) { if (state.isNull("account")) null else UUID.fromString(state.getString("account")) }
    var policy: Policy
        get() = synchronized(lock) { Policy.valueOf(state.getString("policy")) }
        set(value) = synchronized(lock) { update { it.put("policy",value.name) } }
    private val legacy = LegacyDownloads(root)
    val pins = PinEditions(root, lock, { state.getJSONObject("pins") }, ::bound,
        { change -> update { change(it.getJSONObject("pins")) } }, ::commitChecked, legacy, context)

    private fun empty() = JSONObject().put("format_version",4).put("account", JSONObject.NULL)
        .put("pins",JSONObject()).put("policy",Policy.UnmeteredOnly.name).put("consumption_revision",0)
    suspend fun initialize() = withContext(Dispatchers.IO) {
        synchronized(lock) {
            if (loaded) {
                if (error == null) account?.let { legacy.retryPositions(context,it,state.getJSONObject("pins")) }
                return@synchronized
            }
            try {
                val bytes = try { index.readFully() } catch (e: FileNotFoundException) {
                    if (index.baseFile.exists()) throw e else null
                }
                if (bytes != null) {
                    val raw = JSONObject(String(bytes,Charsets.UTF_8))
                    state = when (raw.getInt("format_version")) {
                        4 -> raw
                        2,3 -> legacy.inventory(bytes,raw,empty()).also(::persist)
                        else -> throw IOException("unknown download index version")
                    }
                    account; policy; state.getJSONObject("pins")
                }
                loaded = true
                finishWithdrawal()
                account?.let { legacy.importPositions(context,it) }
                pins.recover()
            } catch (e: Exception) {
                error = LocalStateError("E_LOCAL_CONTENT_INVALID","saved download index needs repair").also { it.initCause(e) }
            }
            loaded = true
        }
    }

    private fun persist(next: JSONObject) {
        if (!root.isDirectory && !root.mkdirs()) throw IOException("cannot create download directory")
        val bytes = next.toString().toByteArray()
        val stream = index.startWrite()
        try {
            stream.write(bytes); stream.fd.sync(); index.finishWrite(stream); syncDirectory(root)
            if (!index.readFully().contentEquals(bytes)) throw IOException("download index commit failed")
        } catch (e: IOException) { index.failWrite(stream); throw e }
    }

    private fun update(change: (JSONObject) -> Unit) = synchronized(lock) {
        checkLoaded()
        val next = JSONObject(state.toString())
        change(next)
        persist(next); state = next; revisionValue++
        listeners.forEach { it() }
    }

    /** Publish admission and the cleanup obligation together. A crash on either side
     * of deletion replays the idempotent obligation with the old pointer already gone. */
    private fun commitChecked(cleanup: String?, change: (JSONObject) -> Unit) = synchronized(lock) {
        finishWithdrawal()
        update { next ->
            change(next.getJSONObject("pins"))
            if (cleanup != null) next.put("retire_original",cleanup)
        }
        finishWithdrawal()
    }

    private fun finishWithdrawal() {
        if (!state.has("retire_original")) return
        val key = state.getString("retire_original")
        val owner = UUID.fromString(state.getString("account"))
        legacy.withdraw(owner,key.substringBeforeLast('/'),key.substringAfterLast('/'))
        update { it.remove("retire_original") }
    }

    private fun checkLoaded() {
        if (!loaded) throw LocalStateError("E_LOCAL_CONTENT_INITIALIZING","download index is initializing")
        error?.let { throw it }
    }

    private fun bound(): UUID = synchronized(lock) {
        checkLoaded()
        account?.takeIf { it == DeviceSession.current()?.accountId() }
            ?: throw LocalStateError("E_LOCAL_CONTENT_UNBOUND","sign in first")
    }

    fun addListener(listener: () -> Unit): () -> Unit {
        listeners += listener
        return { listeners -= listener }
    }

    fun bind(owner: UUID) = synchronized(lock) {
        if (error != null) return@synchronized
        require(account == null || account == owner)
        if (account == null) update { it.put("account",owner.toString()) }
    }

    fun command(owner: UUID, run: () -> JSONObject): JSONObject = synchronized(lock) {
        require(owner == bound()); run()
    }

    fun purge() = synchronized(lock) {
        pins.retire()
        if (root.exists() && !root.deleteRecursively()) throw IOException("could not remove downloaded content")
        state = empty(); error = null; loaded = true; revisionValue++
        listeners.forEach { it() }
    }

    fun snapshot(): JSONObject = synchronized(lock) {
        bound()
        JSONObject().put("revision",revision.toString()).put("account_id",account.toString())
            .put("policy",policy.name).put("auth_required",DeviceSession.current()?.remoteAdmission == "SignInRequired")
            .put("consumption_revision",state.getLong("consumption_revision")).put("pins",pins.index())
    }

    fun openDownloads(): InputStream = ByteArrayInputStream(snapshot().toString().toByteArray())

    fun holdsDirtyPosition(owner: UUID) = synchronized(lock) {
        // An unreadable original index may still contain unsent work. Only explicit
        // discard can release it when the importer could not establish an account.
        error != null && root.exists() || account == owner && legacy.holdsDirtyPosition(owner)
    }

    fun openEpisode(mediaId: UUID): EpisodeLease? = synchronized(lock) {
        bound()
        pins.openEpisode(mediaId)
    }
}
internal fun syncDirectory(directory: File) {
    try {
        val descriptor = Os.open(directory.absolutePath, OsConstants.O_RDONLY, 0)
        try { Os.fsync(descriptor) } finally { Os.close(descriptor) }
    } catch (error: android.system.ErrnoException) { throw IOException("download directory could not be synced", error) }
}
