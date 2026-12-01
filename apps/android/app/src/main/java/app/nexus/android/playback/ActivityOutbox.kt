package app.nexus.android.playback

import android.util.Log
import androidx.core.util.AtomicFile
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.io.IOException
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeFormatterBuilder
import java.util.UUID

/** Canonical millisecond instants: they sort as strings and the server accepts them as `occurred_at`. */
internal val SPAN_INSTANT: DateTimeFormatter = DateTimeFormatterBuilder().appendInstant(3).toFormatter()

/**
 * Listening spans not yet uploaded, durable across process death: one json array
 * of `{accountId, mediaId, span}` in one file, rewritten whole on each change.
 * The live mutable instance belongs to the service's main thread. First
 * provisioning reads existing row owners before any service account can bind.
 */
internal class ActivityOutbox(file: File) {
    class Batch(val mediaId: UUID, val deviceBinding: String, val spans: List<JSONObject>)

    private val file = AtomicFile(file)
    private val entries = mutableListOf<JSONObject>()

    init {
        try {
            val stored = JSONArray(String(this.file.readFully()))
            for (i in 0 until stored.length()) entries += stored.getJSONObject(i)
        } catch (_: FileNotFoundException) {
            // justify-ignore-error: no file yet means nothing is pending.
        }
    }

    fun clear() { entries.clear(); persist() }

    /** Preservation tags only: pending spans cannot establish a server session. */
    fun cachedAccounts(): Set<UUID> = entries.map { UUID.fromString(it.getString("accountId")) }.toSet()

    fun add(accountId: UUID, mediaId: UUID, deviceBinding: String?, span: JSONObject) {
        entries += JSONObject()
            .put("accountId", accountId.toString())
            .put("mediaId", mediaId.toString())
            .put("deviceBinding", deviceBinding ?: JSONObject.NULL)
            .put("span", span)
        persist()
    }

    /** The media with the oldest pending span: its spans in occurrence order, at most 120 and 40 kB. */
    fun next(accountId: UUID): Batch? {
        val mine = entries.filter { it.getString("accountId") == accountId.toString() && !it.isNull("deviceBinding") && it.isNull("refusal") }.sortedBy(::occurredAt)
        val mediaId = mine.firstOrNull()?.getString("mediaId") ?: return null
        val binding = mine.first().getString("deviceBinding")
        var bytes = 0
        val spans = mine.asSequence()
            .filter { it.getString("mediaId") == mediaId && it.getString("deviceBinding") == binding }
            .map { it.getJSONObject("span") }
            .takeWhile { bytes += it.toString().length + 1; bytes <= 40_000 }
            .take(120)
            .toList()
        return Batch(UUID.fromString(mediaId), binding, spans)
    }

    fun settle(batch: Batch, receipts: JSONArray) {
        val accepted = mutableSetOf<String>()
        val refused = mutableMapOf<String,String>()
        require(receipts.length() == batch.spans.size)
        for ((index, span) in batch.spans.withIndex()) {
            val entry = receipts.getJSONObject(index)
            val key = span.getString("capture_key")
            require(entry.getString("capture_key") == key)
            when (entry.getString("status")) {
                "stored", "already_stored" -> accepted.add(key)
                "refused" -> refused[key] = entry.getString("reason")
                else -> error("unknown activity receipt")
            }
        }
        entries.removeAll { entry ->
            val key = entry.getJSONObject("span").getString("capture_key")
            refused[key]?.let { entry.put("refusal",it) }
            key in accepted
        }
        persist()
    }

    private fun occurredAt(entry: JSONObject): String = entry.getJSONObject("span").getString("occurred_at")

    private fun persist() {
        var stream: FileOutputStream? = null
        try {
            stream = file.startWrite()
            stream.write(JSONArray(entries).toString().toByteArray())
            file.finishWrite(stream)
        } catch (error: IOException) {
            // justify-ignore-error: the spans stay in memory and still upload; only
            // their survival of a process death is lost while storage refuses writes.
            stream?.let(file::failWrite)
            Log.w("ActivityOutbox", "spans not persisted", error)
        }
    }
}
