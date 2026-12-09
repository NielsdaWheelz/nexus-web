package app.nexus.android.authored

import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStream
import java.security.MessageDigest
import java.util.UUID

internal enum class ImageMime(val value: String) {
    Png("image/png"), Jpeg("image/jpeg"), Webp("image/webp");

    companion object {
        fun parse(value: String) = entries.first { it.value == value }
    }
}

internal data class AuthoredImage(
    val id: UUID,
    val mime: ImageMime,
    val width: Int,
    val height: Int,
    val sha256: String,
    val bytes: ByteArray,
)

internal fun imageHash(bytes: ByteArray): String =
    MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it.toInt() and 255) }

internal class AuthoredImageArchive(private val account: UUID, private val output: OutputStream) {
    private val entries = JSONArray()

    fun add(id: String, bytes: ByteArray, conflict: Boolean) {
        member("images/$id", bytes)
        entries.put(JSONObject().put("id", id).put("length", bytes.size)
            .put("sha256", imageHash(bytes)).put("conflict", conflict))
    }

    fun finish() {
        val manifest = JSONObject().put("account_id", account.toString())
            .put("row_count", entries.length()).put("images", entries)
        member("manifest.json", manifest.toString().toByteArray())
        output.write(ByteArray(1024))
    }

    private fun member(name: String, bytes: ByteArray) {
        val header = ByteArray(512)
        fun put(offset: Int, value: String) = value.toByteArray(Charsets.US_ASCII).copyInto(header, offset)
        put(0, name)
        put(100, "0000600")
        put(108, "0000000")
        put(116, "0000000")
        put(124, bytes.size.toString(8).padStart(11, '0'))
        put(136, "00000000000")
        put(148, "        ")
        put(156, "0")
        put(257, "ustar")
        put(263, "00")
        val checksum = header.sumOf { it.toInt() and 255 }
        put(148, checksum.toString(8).padStart(6, '0') + "\u0000 ")
        output.write(header)
        output.write(bytes)
        output.write(ByteArray((512 - bytes.size % 512) % 512))
    }
}
