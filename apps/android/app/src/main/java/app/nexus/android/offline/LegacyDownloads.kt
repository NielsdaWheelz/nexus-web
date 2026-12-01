package app.nexus.android.offline

import androidx.core.util.AtomicFile
import app.nexus.android.NexusOriginClient
import java.io.File
import java.io.IOException
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

/** Retains the exact pre-cut index, cursor/conflict payloads and a file digest inventory before
 * changing index format. Only an online server attestation admits old bytes to an edition. */
internal class LegacyDownloads(private val root: File) {
    private val directory = File(root,"migration")
    private val inventory = File(directory,"inventory.json")

    private var nextCursorRetry: Long? = null

    /** SQLite busy and an authored upgrade with undrained writes retain the old inventory.
     * Revisit it on the next ordinary local initialization, including offline starts. */
    fun retryPositions(context: android.content.Context, owner: UUID, pins: JSONObject) {
        val due = nextCursorRetry ?: return
        if (android.os.SystemClock.elapsedRealtime() < due) return
        nextCursorRetry = null
        importPositions(context,owner)
        if (nextCursorRetry != null) return
        for (key in pins.keys()) {
            pins.getJSONObject(key).optJSONObject("manifest")?.let { importPositions(context,owner,it) }
            if (nextCursorRetry != null) return
        }
    }

    private fun publish(file: File, bytes: ByteArray) {
        if (!directory.isDirectory) {
            if (!directory.mkdirs()) throw IOException("cannot stage transfer inventory")
            syncDirectory(root)
        }
        val atomic = AtomicFile(file)
        val stream = atomic.startWrite()
        try {
            stream.write(bytes); stream.fd.sync(); atomic.finishWrite(stream); syncDirectory(directory)
            if (!atomic.readFully().contentEquals(bytes)) throw IOException("transfer inventory did not reopen")
        } catch (error: IOException) { atomic.failWrite(stream); throw error }
    }

    fun inventory(bytes: ByteArray, raw: JSONObject, target: JSONObject): JSONObject {
        val version = raw.getInt("format_version")
        val account = if (raw.isNull("account")) JSONObject.NULL else UUID.fromString(raw.getString("account")).toString()
        val original = File(directory,"original-index.json")
        if (!original.exists()) publish(original,bytes)
        require(AtomicFile(original).readFully().contentEquals(bytes))
        target.put("account",account).put("policy",Policy.valueOf(raw.getString("policy")).name)
            .put("consumption_revision",raw.optLong("consumption_revision",0))
        val items = raw.getJSONArray("items")
        require(account !== JSONObject.NULL || items.length() == 0)
        val rows = JSONArray()
        for (i in 0 until items.length()) {
            val item = items.getJSONObject(i)
            val media = UUID.fromString(item.getString(if (version == 3) "media_id" else "mediaId"))
            val kind = item.getString("kind")
            val ref = "media:$media"
            val selection = if (kind == AUDIO) "episode" else "publication"
            val intent = UUID.nameUUIDFromBytes("$account/$ref/$selection".toByteArray()).toString()
            val packageId = if (item.isNull("package_id")) null else UUID.fromString(item.getString("package_id"))
            val paths = listOfNotNull(File(root,"items/$media"),packageId?.let { File(root,"episodes/$it") },File(root,"staging/${packageId ?: media}"))
            val files = JSONArray()
            paths.filter { it.isDirectory }.forEach { dir ->
                dir.walkTopDown().filter { it.isFile }.forEach { f -> files.put(JSONObject()
                    .put("path",f.relativeTo(root).invariantSeparatorsPath).put("digest",digest(f)).put("byte_count",f.length())) }
            }
            val row = JSONObject().put("ref",ref).put("selection",selection).put("media_id",media.toString()).put("intent_id",intent)
                .put("package_id",packageId?.toString() ?: JSONObject.NULL).put("generation",item.optLong("generation"))
                .put("baseline",item.opt("baseline") ?: JSONObject.NULL).put("device",item.opt("device") ?: JSONObject.NULL)
                .put("position",item.opt("position") ?: JSONObject.NULL).put("files",files)
            rows.put(row)
            if (item.getString("state") != "Removing") target.getJSONObject("pins").put("$ref/$selection",JSONObject()
                .put("ref",ref).put("selection",selection).put("intent_id",intent).put("title",item.getString("title"))
                .put("state","queued").put("error",JSONObject.NULL))
        }
        val result = JSONObject().put("account_id",account).put("original_digest",digest(original)).put("rows",rows)
        publish(inventory,result.toString().toByteArray())
        return target
    }

    private fun retained(account: UUID): List<JSONObject> {
        if (!inventory.isFile) return emptyList()
        val saved = JSONObject(AtomicFile(inventory).readFully().toString(Charsets.UTF_8))
        val entries = saved.getJSONArray("rows")
        if (saved.isNull("account_id") && entries.length() == 0) return emptyList()
        require(saved.getString("account_id") == account.toString())
        return (0 until entries.length()).map(entries::getJSONObject)
    }

    fun holdsDirtyPosition(owner: UUID): Boolean = retained(owner).any {
        !it.isNull("position") && !it.isNull("device") && !it.optBoolean("cursor_parked") && !it.optBoolean("cursor_imported")
    }

    /** Cursor custody transfers at account startup even if a pin cannot refresh. Its owner
     * parks an unproven generation independently; a later body proof can promote that row. */
    @Synchronized fun importPositions(context: android.content.Context, owner: UUID, manifest: JSONObject? = null) {
        val originals = retained(owner).filter { old -> !old.isNull("baseline") && !old.optBoolean("cursor_imported") &&
            (manifest == null || manifest.getString("ref") == old.getString("ref")) }
        if (originals.isEmpty()) return
        val saved = JSONObject(AtomicFile(inventory).readFully().toString(Charsets.UTF_8))
        val entries = saved.getJSONArray("rows")
        var changed = false
        for (old in originals) {
            val proven = manifest?.componentsProven(old).orEmpty()
            val identity = manifest?.takeIf { it.optString("publication_identity") == "g${old.getLong("generation")}" &&
                proven.any { c -> c.getString("role") in setOf("reader","pdf") } }?.get("publication_identity")
            if (old.optBoolean("cursor_parked") && identity == null) continue
            val cursor = JSONObject(old.toString()).apply {
                remove("files"); remove("package_id"); remove("ref"); remove("selection")
                put("pdf_digest",proven.firstOrNull { it.getString("role") == "pdf" }?.get("digest") ?: JSONObject.NULL)
                put("proven_publication",identity ?: JSONObject.NULL)
            }
            val transferred = try {
                app.nexus.android.authored.AuthoredStore.importLegacyCursors(context,owner,JSONArray().put(cursor))
            } catch (error: app.nexus.android.LocalStateError) {
                if (error.code != "E_AUTHORED_UPGRADE_PENDING") throw error
                nextCursorRetry = android.os.SystemClock.elapsedRealtime() + 10_000
                break
            } catch (error: androidx.sqlite.SQLiteException) {
                // BundledSQLiteDriver exposes the SQLite result code in this prefix.
                val code = error.message?.substringAfter("Error code: ","")?.substringBefore(',')?.toIntOrNull()
                if (code == null || (code and 255) !in setOf(5,6)) throw error
                nextCursorRetry = android.os.SystemClock.elapsedRealtime() + 10_000
                break
            }
            if (!transferred) continue
            val row = (0 until entries.length()).map(entries::getJSONObject).single { it.getString("intent_id") == old.getString("intent_id") }
            row.put(if (identity == null) "cursor_parked" else "cursor_imported",true)
            changed = true
        }
        if (changed) publish(inventory,saved.toString().toByteArray())
    }

    fun packageId(account: UUID, manifest: JSONObject): UUID? = retained(account).firstOrNull {
        it.getString("ref") == manifest.getString("ref") && !it.isNull("package_id") &&
            manifest.componentsProven(it).any { c -> c.getString("role") == "audio" }
    }?.getString("package_id")?.let(UUID::fromString)

    private fun proofFile(intent: String, id: String): File {
        require(id.matches(Regex("[0-9a-f]{64}")))
        return File(directory,"$intent-$id.json")
    }

    private fun JSONObject.componentsProven(old: JSONObject): List<JSONObject> {
        val proof = proofFile(old.getString("intent_id"),getString("manifest_id"))
        if (!proof.isFile) return emptyList()
        val saved = JSONObject(AtomicFile(proof).readFully().toString(Charsets.UTF_8))
        require(saved.getString("manifest_id") == getString("manifest_id") && saved.getString("scope") == getString("scope"))
        val verified = saved.getJSONArray("verified")
        val keys = (0 until verified.length()).map(verified::getString).toSet()
        val components = getJSONArray("components")
        return (0 until components.length()).map(components::getJSONObject).filter { it.getString("key") in keys }
    }

    /** Original protected bytes may be reclaimed only after the verified replacement
     * reopens and cursor import has compared the existing head. Unmatched originals stay. */
    @Synchronized fun finishImport(owner: UUID, manifest: JSONObject, objectFile: (JSONObject) -> File) {
        if (!inventory.isFile) return
        val old = retained(owner).singleOrNull { it.getString("ref") == manifest.getString("ref") &&
            it.getString("selection") == manifest.getString("selection") } ?: return
        val proven = manifest.componentsProven(old)
        if (proven.isEmpty()) return
        val files = old.getJSONArray("files")
        val digests = proven.associateBy { it.getString("digest") }
        for (index in 0 until files.length()) {
            val record = files.getJSONObject(index)
            val src = File(root,record.getString("path"))
            val component = digests[record.getString("digest")] ?: continue
            if (!src.isFile) continue
            val installed = objectFile(component)
            if (!installed.isFile || installed.length() != component.getLong("byte_count") || digest(installed) != component.getString("digest"))
                throw IOException("converted download could not be reopened")
            if (src.length() != installed.length() || digest(src) != component.getString("digest")) continue
            if (!src.delete()) throw IOException("could not retire verified original")
            syncDirectory(src.parentFile!!)
        }
    }

    /** A withdrawal can arrive after unpin, while a visit still holds the old scope. Preserve
     * pending cursor identity and observations, then remove protected original captures and bytes. */
    @Synchronized fun withdraw(account: UUID, ref: String, selection: String) {
        val old = retained(account).singleOrNull { it.getString("ref") == ref && it.getString("selection") == selection } ?: return
        val original = File(directory,"original-index.json")
        val raw = JSONObject(AtomicFile(original).readFully().toString(Charsets.UTF_8))
        val rows = raw.getJSONArray("items")
        for (i in 0 until rows.length()) {
            val row = rows.getJSONObject(i)
            if (row.optString("media_id",row.optString("mediaId")) == old.getString("media_id")) {
                listOf("capture","extras","title").forEach(row::remove)
            }
        }
        publish(original,raw.toString().toByteArray())
        val files = old.getJSONArray("files")
        val remove = (0 until files.length()).map { File(root,files.getJSONObject(it).getString("path")) } +
            directory.listFiles().orEmpty().filter { it.name.startsWith(old.getString("intent_id") + "-") }
        for (file in remove) if (file.exists() && !file.delete()) throw IOException("cannot retire original copy")
    }

    /** The old reader archive wrote two ordered members and kept document bytes verbatim.
     * Replace only the wrapper. Editions with different navigation, assets or evidence will
     * have a different digest and remain quarantined until fetched under current authority. */
    private fun normalReader(old: JSONObject, candidate: File): File? {
        val output = File(directory,"${old.getString("intent_id")}-reader.json")
        if (output.isFile) return output
        val tmp = File(directory,output.name + ".tmp")
        val marker = ",\"document\":".toByteArray()
        candidate.inputStream().buffered().use { input ->
            var seen = 0
            var consumed = 0L
            while (seen < marker.size && consumed < 128 * 1024) {
                val byte = input.read()
                if (byte < 0) return null
                consumed++
                seen = if (byte == marker[seen].toInt()) seen + 1 else if (byte == marker[0].toInt()) 1 else 0
            }
            if (seen != marker.size || candidate.length() <= consumed + 1) return null
            tmp.outputStream().use { out ->
                out.write("{\"data\":".toByteArray())
                com.google.common.io.ByteStreams.limit(input,candidate.length()-consumed-1).copyTo(out)
                if (input.read() != '}'.code || input.read() >= 0) return null
                out.write(",\"navigation_key\":null}".toByteArray())
                out.fd.sync()
            }
        }
        if (!tmp.renameTo(output)) throw IOException("could not stage original reader")
        syncDirectory(directory)
        return output
    }

    private fun candidates(old: JSONObject, m: JSONObject): Map<String,File> {
        val files = old.getJSONArray("files")
        val matches = mutableMapOf<String,File>()
        for (index in 0 until files.length()) {
            val row = files.getJSONObject(index)
            val candidate = File(root,row.getString("path"))
            if (candidate.isFile && candidate.length() == row.getLong("byte_count")) {
                matches[row.getString("digest")] = candidate
                if (candidate.name == "reader.json") normalReader(old,candidate)?.let { matches[digest(it)] = it }
            }
        }
        val components = m.getJSONArray("components")
        val available = mutableMapOf<String,File>()
        for (index in 0 until components.length()) {
            val c = components.getJSONObject(index)
            if (c.getString("coverage") != "present") continue
            val sha = c.getString("digest")
            val candidate = matches[sha] ?: continue
            if (candidate.length() != c.getLong("byte_count") || digest(candidate) != sha) continue
            available[c.getString("key")] = candidate
        }
        return available
    }

    fun proven(owner: UUID, m: JSONObject, intent: String): Map<String,File> {
        val old = retained(owner).firstOrNull { it.getString("intent_id") == intent && it.getString("ref") == m.getString("ref") } ?: return emptyMap()
        val keys = m.componentsProven(old).map { it.getString("key") }.toSet()
        if (keys.isEmpty()) return emptyMap()
        return candidates(old,m).filterKeys { it in keys }
    }

    /** The proof is a durable checkpoint. Recovery can finish an interrupted conversion offline. */
    suspend fun verify(origin: NexusOriginClient, owner: UUID, m: JSONObject, intent: String): Map<String,File> {
        val old = retained(owner).firstOrNull { it.getString("intent_id") == intent && it.getString("ref") == m.getString("ref") } ?: return emptyMap()
        val id = m.getString("manifest_id")
        val proof = proofFile(intent,id)
        if (!proof.isFile) {
            val available = candidates(old,m)
            if (available.isEmpty()) return emptyMap()
            val requested = JSONArray()
            for ((key, file) in available) requested.put(JSONObject().put("key", key).put("digest",digest(file)).put("byte_count",file.length()))
            val verified = JSONArray()
            val values = (0 until requested.length()).map(requested::getJSONObject)
            for (batch in values.chunked(64)) {
                val response = origin.verifyMigration(owner,JSONObject().put("ref",m.getString("ref")).put("selection",m.getString("selection"))
                    .put("manifest_id",id).put("members",JSONArray(batch)))
                require(response.getString("scope") == m.getString("scope") && response.getString("manifest_id") == id)
                val keys = response.getJSONArray("verified")
                for (i in 0 until keys.length()) verified.put(keys.getString(i))
            }
            publish(proof, JSONObject().put("manifest_id",id).put("scope",m.getString("scope")).put("verified",verified).toString().toByteArray())
        }
        return proven(owner,m,intent)
    }
}
