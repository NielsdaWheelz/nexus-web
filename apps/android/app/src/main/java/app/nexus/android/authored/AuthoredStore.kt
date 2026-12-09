package app.nexus.android.authored

import android.content.Context
import android.util.Base64
import androidx.sqlite.SQLiteConnection
import androidx.sqlite.SQLiteStatement
import androidx.sqlite.driver.bundled.BundledSQLiteDriver
import app.nexus.android.LocalStateError
import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStream
import java.util.UUID

internal const val AUTHORED_FORMAT_REVISION = 10
internal const val AUTHORED_TRANSFER_BYTES = 16 * 1024 * 1024
private val workTables = listOf("work_selections", "todos", "habits", "habit_checks", "cards", "card_reviews")
private const val RECOVERY_ROW = "lane='image_recovery' AND key='frozen'"

internal fun isWorkRegisterKind(kind: String?) = when (kind) {
    "work_agenda", "work_waiting", "work_habits", "work_record" -> true
    else -> false
}
internal fun isCapturedIndexKind(kind: String?) = when (kind) {
    "page_register", "habits", "mentions" -> true
    else -> isWorkRegisterKind(kind)
}

/** One serialized bundled-SQLite connection per bound account. Kotlin owns SQL
 * transactions, never CRDT merging. Every projection accompanies merged states
 * from the signed shared kernel. FULL commits precede all saved receipts.
 * Scope pages retry keyed staging upserts and durable cursors; complete activation
 * and immediate revocation advance the observable revision without authored writes.
 * Derived normalization may restart only an unfinished interval's stored raw rows.
 * Its final output transaction proves exact contiguous coverage before marking
 * completion; a peer reset returns ordinary retry rather than a sync failure.
 * Pages compare their requested durable cursor; effective withdrawal discards
 * staging and the final read's store revision fences atomic publication.
 * Complete fresh metadata permits exact active-reading reuse, never reuse from
 * unpublished first-setup staging. The shared SQL owns its equality proof. */
internal class AuthoredStore(private val context: Context, val account: UUID) {
    companion object {
        /** Called while committing a proven legacy edition. An existing device edit
         * wins. The original inventory remains available if the comparisons fail. */
        fun importLegacyCursors(context: Context, owner: UUID, legacyInventory: JSONArray): Boolean {
            if (legacyInventory.length() == 0) return true
            val store = AuthoredStore(context,owner)
            try {
                return store.transaction {
                    var complete = true
                    for (index in 0 until legacyInventory.length()) {
                        val item = legacyInventory.getJSONObject(index)
                        val baseline = item.optJSONObject("baseline") ?: continue
                        val proven = !item.isNull("proven_publication")
                        val position = if (item.isNull("position")) "Canonical" else item.getString("position")
                        if (!proven && position == "Canonical") continue
                        val identity = if (proven) item.getString("proven_publication") else "g${item.getLong("generation")}"
                        val ref = "media:${item.getString("media_id")}"
                        val intent = item.getString("intent_id")
                        val parkedKey = JSONArray().put(ref).put("legacy:$intent").toString()
                        val key = if (proven) JSONArray().put(ref).put(identity).toString() else parkedKey
                        val parked = store.rows("SELECT body FROM device_work WHERE lane='cursor' AND key=?",parkedKey).optJSONObject(0)
                            ?.let {JSONObject(it.getString("body"))}
                        if (parked != null && !parked.isNull("transferredTo")) continue
                        val stored = store.rows("SELECT body FROM device_work WHERE lane='cursor' AND key=?",key).optJSONObject(0)
                        if (stored != null) {
                            if (JSONObject(stored.getString("body")).optString("legacyIntent") != intent) complete=false
                            continue
                        }
                        val view = JSONObject().put("kind",position)
                        val dirty = item.optJSONObject("device")
                        if (position == "Canonical") view.put("snapshot",baseline)
                        else {
                            requireNotNull(dirty)
                            view.put(if (position == "Conflict") "canonical" else "baseline",baseline)
                                .put("device",dirty.getJSONObject("locator")).put("adoptUnresolved",dirty.getBoolean("adopt_unresolved"))
                        }
                        val sequence = UUID.randomUUID().toString()
                        // The old sender could have landed a write before termination.
                        // A frozen sending marker makes the new sender read its result first.
                        val sending = if (position == "Pending") JSONObject().put("sequence",sequence)
                            .put("locator",view.getJSONObject("device")).put("revision",baseline.getInt("revision"))
                            .put("adopt",view.getBoolean("adoptUnresolved")) else JSONObject.NULL
                        val body = JSONObject().put("ref",ref).put("identity",identity).put("generation",item.getLong("generation"))
                            .put("view",view).put("sequence",sequence).put("sending",sending).put("legacyIntent",intent)
                            .put("pdfDigest",item.opt("pdf_digest") ?: JSONObject.NULL).put("legacyUnproven",!proven)
                        val status = if (!proven) "blocked" else when (position) { "Canonical" -> "clean"; "Pending" -> "pending"; else -> "blocked" }
                        store.run("INSERT INTO device_work(lane,key,revision,status,body) VALUES('cursor',?,?,?,?)",
                            key,sequence,status,body.toString())
                        if (proven && parked != null) {
                            parked.put("transferredTo",key)
                            store.run("UPDATE device_work SET revision=?,status='clean',body=? WHERE lane='cursor' AND key=?",
                                UUID.randomUUID().toString(),parked.toString(),parkedKey)
                        }
                    }
                    complete
                }
            } finally {store.close()}
        }
    }
    private class Plan(val sql: String, var statement: SQLiteStatement? = null)
    private val queries = JSONObject(context.assets.open("app/authored-queries.json").bufferedReader().use { it.readText() }).let { source ->
        source.keys().asSequence().associateWith { Plan(source.getString(it)) }
    }
    private val connection: SQLiteConnection
    var imageRecoveryEpoch = 0L
        private set
    init {
        val directory = context.filesDir.resolve("authored").also { check(it.exists() || it.mkdirs()) }
        connection = BundledSQLiteDriver().open(directory.resolve("$account.sqlite3").path)
        try {
            val schema = JSONObject(context.assets.open("app/authored-schema.json").bufferedReader().use { it.readText() })
            fun apply(name: String) {
                val statements = schema.getJSONArray(name)
                for (index in 0 until statements.length()) run(statements.getString(index))
            }
            run("PRAGMA busy_timeout=3000")
            apply("pragmas")
            run("CREATE VIRTUAL TABLE temp.authored_fts_probe USING fts5(text)")
            run("DROP TABLE temp.authored_fts_probe")
            transaction {
                val existing = rows("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='replica_state'").length() > 0
                val state = if (existing) rows("SELECT account_id,format_revision FROM replica_state WHERE singleton=1").optJSONObject(0) else null
                var rebuild = false
                if (state != null) {
                    check(state.getString("account_id") == account.toString())
                    val format = state.getInt("format_revision")
                    rebuild = format == AUTHORED_FORMAT_REVISION - 1
                    check(rebuild || format == AUTHORED_FORMAT_REVISION) { "authored format mismatch; drain the previous client before reprovisioning this device" }
                    if (rebuild && hasPending())
                        throw LocalStateError("E_AUTHORED_UPGRADE_PENDING", "sync all writing with the previous client before updating this device")
                }
                apply("create")
                run("INSERT OR IGNORE INTO replica_state VALUES(1,?,?,0,0,0,0,?,0)", account.toString(), UUID.randomUUID().toString(), AUTHORED_FORMAT_REVISION)
                if (rebuild) apply("rebuild")
            }
        } catch (error: Throwable) { connection.close(); throw error }
    }
    private fun run(sql: String, vararg values: Any?) { rows(sql, *values) }
    private fun rows(sql: String, vararg values: Any?): JSONArray = connection.prepare(sql).use { readRows(it, *values) }
    private fun readRows(statement: SQLiteStatement, vararg values: Any?): JSONArray {
        values.forEachIndexed { index, value -> when (value) {
            null, JSONObject.NULL -> statement.bindNull(index + 1)
            is ByteArray -> statement.bindBlob(index + 1, value)
            is Long -> statement.bindLong(index + 1, value)
            is Int -> statement.bindLong(index + 1, value.toLong())
            is Boolean -> statement.bindLong(index + 1, if (value) 1 else 0)
            else -> statement.bindText(index + 1, value.toString())
        } }
        val result = JSONArray()
        while (statement.step()) {
            val row = JSONObject()
            for (index in 0 until statement.getColumnCount()) {
                val name = statement.getColumnName(index)
                row.put(name, when {
                    statement.isNull(index) -> JSONObject.NULL
                    name == "merge_bytes" -> Base64.encodeToString(statement.getBlob(index), Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
                    else -> statement.getText(index)
                })
            }
            result.put(row)
        }
        return result
    }
    private fun readPlan(planKey: String, vararg values: Any?): JSONArray {
        val plan = queries.getValue(planKey)
        val statement = plan.statement ?: connection.prepare(plan.sql).also { plan.statement = it }
        try {
            val result = readRows(statement, *values)
            statement.reset()
            statement.clearBindings()
            return result
        } catch (error: Throwable) {
            plan.statement = null
            try { statement.close() } catch (closeError: Throwable) { error.addSuppressed(closeError) }
            throw error
        }
    }
    private fun <T> transaction(work: () -> T): T {
        run("BEGIN IMMEDIATE")
        try { val result = work(); run("COMMIT"); return result }
        catch (error: Throwable) { run("ROLLBACK"); throw error }
    }
    fun hasUnsettledDeviceWork(): Boolean = rows("SELECT 1 FROM device_work WHERE status != 'clean' LIMIT 1").length() > 0

    fun deviceRows(request: JSONObject): JSONArray {
        if (request.has("prefix")) {
            val prefix = request.getString("prefix")
            return rows("SELECT key,revision,status,body FROM device_work WHERE lane=? AND substr(key,1,length(?))=? ORDER BY key",
                request.getString("lane"),prefix,prefix)
        }
        val field = if (request.has("key")) "key" else "status"
        return rows("SELECT key,revision,status,body FROM device_work WHERE lane=? AND $field=? ORDER BY key LIMIT 120",
            request.getString("lane"), request.getString(field))
    }

    fun deviceChange(request: JSONObject): Boolean {
        val lane = request.getString("lane")
        val key = request.getString("key")
        val row = request.optJSONObject("row") ?: return rows(
            "DELETE FROM device_work WHERE lane=? AND key=? AND revision=? RETURNING key", lane, key, request.getString("expected")).length() == 1
        val revision = row.getString("revision")
        val status = row.getString("status")
        val body = row.getString("body")
        val changed = if (request.isNull("expected"))
            rows("INSERT INTO device_work(lane,key,revision,status,body) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING key", lane,key,revision,status,body)
        else rows("UPDATE device_work SET revision=?,status=?,body=? WHERE lane=? AND key=? AND revision=? RETURNING key",
            revision,status,body,lane,key,request.getString("expected"))
        return changed.length() == 1
    }

    fun replica(): JSONObject {
        val row = rows("SELECT * FROM replica_state WHERE singleton=1").getJSONObject(0)
        row.remove("singleton")
        row.put("format_revision", row.getString("format_revision").toInt())
        row.put("provisioning_complete", row.getString("provisioning_complete") == "1")
        return row
    }
    fun readSnapshot(request: JSONObject): JSONObject {
        val replica = replica()
        val result = JSONObject().put("replica", replica)
        if (!request.isNull("revision") && request.getString("revision") != replica.getString("store_revision")) return result
        val selection = request.getJSONObject("selection")
        val states = states(selection)
        val incident = selection.optJSONArray("incident_refs")
        if (incident != null) {
            val links = states.getJSONArray("links")
            val known = (0 until links.length()).mapTo(mutableSetOf()) { links.getJSONObject(it).getString("link_id") }
            for (index in 0 until incident.length()) {
                val rows = rows(sql("incident_links"), incident.getString(index))
                for (row in 0 until rows.length()) {
                    val edge = JSONObject(rows.getJSONObject(row).getString("state_json"))
                    if (known.add(edge.getString("link_id"))) links.put(edge)
                }
            }
        }
        val records = buildList {
            for (key in listOf("resources", "links", "passages", "source_stubs") + workTables) {
                val rows = states.getJSONArray(key)
                for (index in 0 until rows.length()) add(JSONObject().put("kind", key).put("value", rows.getJSONObject(index)))
            }
        }
        return packRecords(result, request.getInt("start"), records.size) { index -> records[index] }
    }
    private fun packRecords(result: JSONObject, start: Int, count: Int,
                            reduce: ((JSONObject) -> Unit)? = null, read: (Int) -> JSONObject): JSONObject {
        require(start in 0..count)
        val output = JSONArray()
        var bytes = 0
        var end = start
        while (end < count) {
            val record = read(end)
            var size = record.toString().toByteArray(Charsets.UTF_8).size + 1
            if (size > AUTHORED_TRANSFER_BYTES - 1024 && reduce != null) {
                reduce(record)
                size = record.toString().toByteArray(Charsets.UTF_8).size + 1
            }
            require(size <= AUTHORED_TRANSFER_BYTES - 1024) { "stored writing record exceeds the native transfer limit" }
            if (bytes + size > AUTHORED_TRANSFER_BYTES - 1024) break
            output.put(record)
            bytes += size
            end++
        }
        return result.put("records", output).put("next", if (end < count) end else JSONObject.NULL)
    }
    fun states(selection: JSONObject): JSONObject {
        val result = JSONObject()
        val tables = listOf(Triple("resources", "ref", "refs"), Triple("links", "link_id", "link_ids"), Triple("passages", "anchor_id", "anchor_ids"), Triple("source_stubs", "source_ref", "source_refs")) +
            workTables.map { Triple(it, "ref", "refs") }
        for ((table, key, selector) in tables) {
            val ids = selection.optJSONArray(selector) ?: JSONArray()
            require(ids.length() <= 1000)
            val values = Array(ids.length()) { ids.getString(it) }
            val matches = if (ids.length() == 0) JSONArray() else rows("SELECT state_json${if (table == "resources") ",merge_bytes" else ""} FROM $table WHERE $key IN (${values.joinToString(",") { "?" }}) ORDER BY $key", *values)
            val decoded = JSONArray()
            for (index in 0 until matches.length()) {
                val match = matches.getJSONObject(index)
                val state = JSONObject(match.getString("state_json"))
                if (table == "resources") state.put(if (state.getString("kind") == "page") "title_state" else "body_state", match.getString("merge_bytes"))
                decoded.put(state)
            }
            result.put(table, decoded)
        }
        return result
    }
    private fun write(states: JSONObject, literalFields: JSONArray?) {
        val resources = states.getJSONArray("resources")
        val projections = states.getJSONArray("projections")
        val byRef = (0 until projections.length()).associate { projections.getJSONObject(it).let { row -> row.getString("ref") to row } }
        for (index in 0 until resources.length()) {
            val resource = JSONObject(resources.getJSONObject(index).toString())
            val ref = resource.getString("ref")
            val projection = byRef[ref] ?: error("missing authored projection")
            val encoded = when (resource.getString("kind")) { "note", "highlight" -> resource.remove("body_state") as String; "page" -> resource.remove("title_state") as String; else -> error("unknown authored resource kind") }
            val bytes = Base64.decode(encoded, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
            run("INSERT INTO resources(ref,kind,state_json,merge_bytes,projection_json,visible,body_text,title,local_date,source_ref) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(ref) DO UPDATE SET state_json=excluded.state_json,merge_bytes=excluded.merge_bytes,projection_json=excluded.projection_json,visible=excluded.visible,body_text=excluded.body_text,title=excluded.title,local_date=excluded.local_date,source_ref=excluded.source_ref", ref, resource.getString("kind"), resource.toString(), bytes, projection.toString(), projection.getBoolean("visible"), projection.opt("body_text"), projection.opt("title"), projection.opt("local_date"), projection.opt("source_ref"))
            run("DELETE FROM reference_index WHERE owner_ref=?", ref)
            val refs = projection.getJSONArray("embedded_refs")
            for (at in 0 until refs.length()) run("INSERT OR IGNORE INTO reference_index VALUES(?,?)", ref, refs.getString(at))
        }
        for (table in workTables) {
            val work = states.getJSONArray(table)
            for (index in 0 until work.length()) {
                val row = work.getJSONObject(index)
                val ref = row.getString("ref")
                when (table) {
                    "habit_checks" -> run("INSERT INTO habit_checks(ref,local_date,state_json) VALUES(?,?,?) ON CONFLICT(ref,local_date) DO UPDATE SET state_json=excluded.state_json", ref, row.getString("local_date"), row.toString())
                    "card_reviews" -> run("INSERT INTO card_reviews(ref,id,state_json) VALUES(?,?,?) ON CONFLICT(ref,id) DO UPDATE SET state_json=excluded.state_json", ref, row.getString("id"), row.toString())
                    else -> run("INSERT INTO $table(ref,state_json) VALUES(?,?) ON CONFLICT(ref) DO UPDATE SET state_json=excluded.state_json", ref, row.toString())
                }
            }
        }
        val links = states.getJSONArray("links")
        for (index in 0 until links.length()) {
            val link = links.getJSONObject(index)
            val added = link.getJSONObject("add_vv"); val removed = link.getJSONObject("remove_vv")
            val visible = added.keys().asSequence().any { added.getString(it).toLong() > removed.optString(it, "0").toLong() }
            run("INSERT INTO links VALUES(?,?,?,?,?,?,?) ON CONFLICT(link_id) DO UPDATE SET position_a=excluded.position_a,position_b=excluded.position_b,visible=excluded.visible,state_json=excluded.state_json", link.getString("link_id"), link.getString("endpoint_a"), link.getString("endpoint_b"), link.optJSONObject("position_a")?.getString("value"), link.optJSONObject("position_b")?.getString("value"), visible, link.toString())
        }
        val passages = states.getJSONArray("passages")
        for (index in 0 until passages.length()) {
            val state = passages.getJSONObject(index)
            val key = JSONArray().put(state.getString("source_ref")).put(state.getString("normalized_exact")).put(state.getString("prefix")).put(state.getString("suffix"))
            val projection = byRef["passage_anchor:${state.getString("anchor_id")}"] ?: error("missing passage projection")
            run("INSERT INTO passages VALUES(?,?,?,?,?) ON CONFLICT(anchor_id) DO UPDATE SET state_json=excluded.state_json,projection_json=excluded.projection_json", state.getString("anchor_id"), state.getString("source_ref"), key.toString(), state.toString(), projection.toString())
        }
        val stubs = states.getJSONArray("source_stubs")
        for (index in 0 until stubs.length()) { val state = stubs.getJSONObject(index); run("INSERT INTO source_stubs VALUES(?,?) ON CONFLICT(source_ref) DO UPDATE SET state_json=excluded.state_json", state.getString("source_ref"), state.toString()) }
        val indexed = mutableSetOf<String>()
        for (index in 0 until resources.length()) indexed.add(resources.getJSONObject(index).getString("ref"))
        for (index in 0 until passages.length()) indexed.add("passage_anchor:${passages.getJSONObject(index).getString("anchor_id")}")
        for (index in 0 until stubs.length()) indexed.add(stubs.getJSONObject(index).getString("source_ref"))
        val searchSql = sql("search_index")
        val removeSql = sql("search_remove")
        for (ref in indexed) { run("DELETE FROM literal_fields WHERE ref=?", ref); run(removeSql, ref); run(searchSql, ref) }
        if (literalFields != null) installLiterals(literalFields)
        if (literalsComplete && indexed.isNotEmpty()) {
            val supplied = (0 until (literalFields?.length() ?: 0)).map { literalFields!!.getJSONArray(it).getString(0) }.toSet()
            literalsComplete = supplied.containsAll(indexed)
        }
        partialLiteral = null
    }
    fun commit(frame: JSONObject, literalFields: JSONArray?, images: List<AuthoredImage>): JSONObject = transaction {
        val current = replica(); val change = frame.getJSONObject("change")
        val sequence = change.getString("command_seq").toLong()
        require(frame.getString("replica_id") == current.getString("replica_id"))
        if (sequence <= current.getString("command_seq").toLong()) return@transaction JSONObject().put("kind", "committed").put("command_seq", sequence.toString()).put("store_revision", current.getString("store_revision")).put("pending", hasPending())
        require(sequence == current.getString("command_seq").toLong() + 1)
        if (frame.getString("expected_store_revision") != current.getString("store_revision")) return@transaction JSONObject().put("kind", "stale").put("store_revision", current.getString("store_revision"))
        val source = change.toString(); val byteCount = source.toByteArray().size
        require(byteCount <= 2 * 1024 * 1024)
        requireWriting()
        write(frame.getJSONObject("states"), literalFields)
        run("INSERT INTO pending_changes VALUES(?,?,?)", sequence, source, byteCount)
        for (image in images) insertImage(image, "owed")
        val revision = current.getString("store_revision").toLong() + 1
        run("UPDATE replica_state SET command_seq=?,store_revision=?,lamport=MAX(lamport,?) WHERE singleton=1", sequence, revision, change.getString("lamport").toLong())
        JSONObject().put("kind", "committed").put("command_seq", sequence.toString()).put("store_revision", revision.toString()).put("pending", true)
    }
    private fun insertImage(image: AuthoredImage, transfer: String) {
        run("INSERT INTO authored_images(id,mime,width,height,sha256,bytes,transfer) VALUES(?,?,?,?,?,?,?)",
            image.id, image.mime.value, image.width, image.height, image.sha256, image.bytes, transfer)
    }

    fun image(id: UUID): AuthoredImage? = connection.prepare(
        "SELECT id,mime,width,height,sha256,bytes FROM authored_images WHERE id=?"
    ).use {
        it.bindText(1, id.toString())
        if (it.step()) imageRow(it) else null
    }

    fun nextImage(after: String): AuthoredImage? = connection.prepare(
        "SELECT id,mime,width,height,sha256,bytes FROM authored_images WHERE transfer='owed' ORDER BY id<=?,id LIMIT 1"
    ).use {
        it.bindText(1, after)
        if (it.step()) imageRow(it) else null
    }

    private fun imageRow(row: SQLiteStatement) = AuthoredImage(
        UUID.fromString(row.getText(0)), ImageMime.parse(row.getText(1)), row.getLong(2).toInt(),
        row.getLong(3).toInt(), row.getText(4), row.getBlob(5),
    )

    fun cacheImage(image: AuthoredImage): AuthoredImage {
        val existing = this.image(image.id)
        if (existing != null) return existing
        insertImage(image, "confirmed")
        return image
    }

    fun settleImage(id: UUID, refusal: String?) {
        run("UPDATE authored_images SET transfer=?,reason=? WHERE id=? AND transfer='owed'",
            if (refusal == null) "confirmed" else "refused", refusal, id)
    }

    fun retryRefusedImages(): Boolean {
        requireWriting()
        return rows("""UPDATE authored_images SET transfer='owed',reason=NULL
            WHERE transfer='refused' AND reason!='E_AUTHORED_IMAGE_CONFLICT' RETURNING id""").length() > 0
    }

    fun imageDebt(): JSONObject {
        val debt = rows("SELECT DISTINCT transfer FROM authored_images WHERE transfer!='confirmed'")
        val states = (0 until debt.length()).map { debt.getJSONObject(it).getString("transfer") }
        return JSONObject().put("owed", "owed" in states).put("refused", "refused" in states)
    }

    fun imageRecoveryFrozen(): Boolean = rows("SELECT 1 FROM device_work WHERE $RECOVERY_ROW").length() != 0

    fun requireWriting() {
        if (imageRecoveryFrozen()) throw LocalStateError("E_AUTHORED_RECOVERY_FROZEN", "writing is paused for image recovery")
    }

    fun setImageRecovery(frozen: Boolean) {
        if (frozen == imageRecoveryFrozen()) return
        if (frozen) run("INSERT OR IGNORE INTO device_work VALUES('image_recovery','frozen','frozen','clean','{}')")
        else run("DELETE FROM device_work WHERE $RECOVERY_ROW")
        imageRecoveryEpoch++
    }

    fun exportImages(output: OutputStream) {
        check(imageRecoveryFrozen())
        val archive = AuthoredImageArchive(account, output)
        connection.prepare("SELECT id,bytes,reason FROM authored_images ORDER BY id").use { images ->
            while (images.step()) archive.add(images.getText(0), images.getBlob(1),
                !images.isNull(2) && images.getText(2) == "E_AUTHORED_IMAGE_CONFLICT")
        }
        archive.finish()
    }

    private fun checkedSequence(key: JSONObject): Long {
        val current = replica()
        require(key.getString("account_id") == current.getString("account_id") && key.getString("replica_id") == current.getString("replica_id"))
        return key.getString("command_seq").toLong().also { require(it in 0L..current.getString("command_seq").toLong()) }
    }
    fun uploaded(key: JSONObject): Boolean {
        val sequence = checkedSequence(key)
        return rows("SELECT command_seq FROM pending_changes WHERE command_seq=?", sequence).length() == 0
    }
    fun hasPending(): Boolean = connection.prepare("SELECT 1 FROM pending_changes LIMIT 1").use { it.step() }
    fun pending(): JSONArray {
        val records = rows(sql("pending_changes"))
        val changes = JSONArray(); var bytes = 256
        for (index in 0 until records.length()) { val row = records.getJSONObject(index); val size = row.getString("byte_length").toInt(); if (bytes + size > 3 * 1024 * 1024 - 1024) break; bytes += size + 1; changes.put(JSONObject(row.getString("change_json"))) }
        return changes
    }
    fun acknowledge(key: JSONObject): Boolean = transaction {
        run("DELETE FROM pending_changes WHERE command_seq<=?", checkedSequence(key))
        hasPending()
    }
    fun applyRemote(frame: JSONObject): JSONObject = transaction {
        val current = replica()
        if (frame.getString("expected_store_revision") != current.getString("store_revision") ||
            frame.getString("expected_server_cursor") != current.getString("server_cursor")
        ) return@transaction JSONObject().put("kind", "stale")
        require(current.getBoolean("provisioning_complete"))
        val entries = frame.getJSONArray("changes")
        val replicaId = current.getString("replica_id")
        val committedPrefix = current.getString("command_seq").toLong()
        var cursor = current.getString("server_cursor").toLong()
        var lamport = current.getString("lamport").toLong()
        var incoming = 0
        for (index in 0 until entries.length()) {
            val entry = entries.getJSONObject(index)
            val next = entry.getString("server_seq").toLong()
            require(next == cursor + 1)
            val change = entry.getJSONObject("change")
            if (entry.getString("replica_id") == replicaId) {
                require(change.getString("command_seq").toLong() in 1L..committedPrefix)
            } else incoming++
            cursor = next
            lamport = maxOf(lamport, change.getString("lamport").toLong())
        }
        require(cursor.toString() == frame.getString("next_cursor"))
        if (incoming > 0) write(frame.getJSONObject("states"), frame.optJSONArray("literal_fields"))
        run("UPDATE replica_state SET server_cursor=?,store_revision=store_revision+?,lamport=? WHERE singleton=1", cursor, incoming, lamport)
        replica()
    }
    fun resetProvisioning() = transaction {
        require(!replica().getBoolean("provisioning_complete"))
        for (table in listOf("resources", "links", "passages", "source_stubs", "reference_index", "search_documents", "literal_fields")) run("DELETE FROM $table")
    }
    fun stage(states: JSONObject, literalFields: JSONArray?) = transaction { require(!replica().getBoolean("provisioning_complete")); write(states, literalFields) }
    fun finishProvisioning(cursor: String, counts: JSONObject, lamport: String) = transaction {
        for (table in listOf("resources", "links", "passages", "source_stubs") + workTables) require(rows("SELECT COUNT(*) AS count FROM $table").getJSONObject(0).getString("count").toLong() == counts.getLong(table))
        run("UPDATE replica_state SET provisioning_complete=1,server_cursor=?,store_revision=store_revision+1,lamport=MAX(lamport,?) WHERE singleton=1", cursor.toLong(), lamport.toLong())
    }
    private fun sql(name: String): String = queries.getValue(name).sql
    private val literalNames = listOf("title", "body", "quote")
    private data class LiteralAssembly(val ticket: String, val ref: String, val revision: String, val fields: List<StringBuilder>, var active: Int = 0)
    private var partialLiteral: LiteralAssembly? = null
    private var literalsComplete = false

    private fun installLiterals(items: JSONArray) {
        for (index in 0 until items.length()) {
            val row = items.getJSONArray(index)
            run(sql("literal_write"), row.getString(0), row.getString(1), row.getString(2), row.getString(3))
        }
    }

    fun literalInstall(request: JSONObject) = transaction {
        if (replica().getString("store_revision") == request.getString("revision")) installLiterals(request.getJSONArray("items"))
    }

    fun literalInputs(): JSONObject {
        val missing = rows(sql("literal_missing"))
        val items = JSONArray()
        for (index in 0 until missing.length()) {
            val ref = missing.getJSONObject(index).getString("ref")
            val source = sql("literal_source")
            val short = rows("SELECT title,body,quote FROM ($source) WHERE length(CAST(COALESCE(title,'') AS BLOB))+length(CAST(COALESCE(body,'') AS BLOB))+length(CAST(COALESCE(quote,'') AS BLOB))<=8192", ref)
            val fields = short.optJSONObject(0)?.let { row -> JSONArray().apply { for (field in literalNames) put(if (row.isNull(field)) "" else row.getString(field)) } }
            items.put(JSONObject().put("ref", ref).put("fields", fields ?: JSONObject.NULL))
        }
        return JSONObject().put("revision", replica().getString("store_revision")).put("items", items)
    }

    fun literalPiece(request: JSONObject): JSONObject {
        if (replica().getString("store_revision") != request.getString("revision")) return JSONObject().put("changed", true).put("chunk", JSONObject.NULL)
        val field = request.getString("field"); require(field in literalNames)
        val offset = request.getLong("offset"); require(offset >= 0)
        val source = sql("literal_source")
        val part = rows("SELECT substr(CAST(COALESCE($field,'') AS BLOB),?2+1,65536) AS merge_bytes FROM ($source)", request.getString("ref"), offset).getJSONObject(0)
        return JSONObject().put("changed", false).put("chunk", part.getString("merge_bytes"))
    }

    fun literalPart(request: JSONObject): Boolean {
        val ticket = request.getString("ticket")
        val ref = request.getString("ref")
        val revision = request.getString("revision")
        if (replica().getString("store_revision") != revision) return false
        val field = literalNames.indexOf(request.getString("field")); require(field >= 0)
        val offset = request.getInt("offset")
        val value = request.getString("text")
        require(value.length <= 65536)
        if (field == 0 && offset == 0) partialLiteral = LiteralAssembly(ticket, ref, revision, List(3) { StringBuilder() })
        val part = partialLiteral ?: return false
        if (part.ticket != ticket || part.ref != ref || part.revision != revision || part.active != field || part.fields[field].length != offset) return false
        part.fields[field].append(value)
        if (request.getBoolean("last")) part.active++
        if (part.active == 3) { run(sql("literal_write"), ref, part.fields[0].toString(), part.fields[1].toString(), part.fields[2].toString()); partialLiteral = null }
        return true
    }
    fun scopeProgress(): JSONObject {
        val state = rows(sql("scope_state")).getJSONObject(0)
        val pending = if (state.getInt("metadata_complete") == 1) rows(sql("scope_pending_reading")) else JSONArray()
        return state.put("metadata_complete", state.getInt("metadata_complete") == 1)
            .put("reading_ref", if (pending.length() > 0) pending.getJSONObject(0).getString("reading_ref") else JSONObject.NULL)
            .put("text_cursor", if (pending.length() > 0) pending.getJSONObject(0).opt("cursor") else JSONObject.NULL)
            .put("raw_complete", pending.length() > 0 && pending.getJSONObject(0).getInt("raw_complete") == 1)
            .put("metadata_records", state.getLong("metadata_records"))
            .put("readings_total", state.getLong("readings_total"))
            .put("readings_complete", state.getLong("readings_complete"))
    }
    fun scopeRefs(after: String?): JSONObject {
        val records = rows(sql("scope_active_refs"), after, after)
        return JSONObject().put("refs", JSONArray().apply { for (index in 0 until records.length()) put(records.getJSONObject(index).getString("scope_ref")) })
    }
    fun scopeRepairRefs(refs: JSONArray): JSONObject {
        val records = rows(sql("scope_repair_refs"), refs.toString())
        return JSONObject().put("refs", JSONArray().apply { for (index in 0 until records.length()) put(records.getJSONObject(index).getString("scope_ref")) })
    }
    fun scopeNeedsRepair(): JSONObject = JSONObject().put("needed", rows(sql("scope_needs_repair")).getJSONObject(0).getInt("needed") == 1)
    private fun pruneScope() {
        for (table in listOf("scope_facts", "scope_readings", "scope_intervals", "scope_text", "scope_normalized", "scope_normalized_complete", "scope_text_complete", "scope_text_progress")) run(sql("${table}_prune"))
    }
    fun scopeReset(revision: String, repair: Boolean) = transaction {
        val state = scopeProgress()
        if (state.optString("staging_revision") != revision) {
            pruneScope()
            if (state.optString("active_revision") == revision && !repair) run(sql("scope_discard")) else run(sql("scope_begin"), revision)
        }
    }
    fun scopeRevoke(refs: JSONArray): Boolean = transaction {
        if (refs.length() == 0) return@transaction false
        val input = refs.toString()
        if (rows(sql("scope_revoke_effective"), input).getJSONObject(0).getInt("effective") != 1) return@transaction false
        for (name in listOf("scope_revoke", "scope_revoke_text", "scope_revoke_complete", "scope_revoke_progress", "scope_revoke_intervals", "scope_revoke_normalized", "scope_revoke_normalized_complete")) run(sql(name), input)
        run(sql("scope_discard")); run(sql("scope_changed"))
        true
    }
    fun scopeMetadata(page: JSONObject, requestedCursor: String?): Boolean = transaction {
        val revision = page.getString("revision")
        val state = scopeProgress()
        val cursor = if (state.isNull("metadata_cursor")) null else state.getString("metadata_cursor")
        if (state.optString("staging_revision") != revision || state.getBoolean("metadata_complete") || cursor != requestedCursor) return@transaction false
        val input = page.getJSONArray("records").toString()
        for (name in listOf("scope_metadata_facts", "scope_metadata_readings", "scope_metadata_intervals")) run(sql(name), revision, input)
        run(sql("scope_metadata_cursor"), page.opt("next_cursor"), page.isNull("next_cursor"), revision)
        true
    }
    fun scopeText(page: JSONObject, requestedCursor: String?): Boolean = transaction {
        val revision = page.getString("revision"); val reading = page.getString("reading_ref")
        val state = scopeProgress()
        val cursor = if (state.isNull("text_cursor")) null else state.getString("text_cursor")
        if (state.optString("staging_revision") != revision || !state.getBoolean("metadata_complete") || state.optString("reading_ref") != reading || state.getBoolean("raw_complete") || cursor != requestedCursor) return@transaction false
        run(sql("scope_text_chunks"), revision, reading, page.getJSONArray("chunks").toString())
        run(sql("scope_text_cursor"), revision, reading, page.opt("next_cursor"), page.isNull("next_cursor"))
        true
    }
    fun scopeReuse(revision: String, reading: String): Boolean = transaction {
        val state = scopeProgress()
        if (state.optString("staging_revision") != revision || !state.getBoolean("metadata_complete") || state.optString("reading_ref") != reading || state.getBoolean("raw_complete") || !state.isNull("text_cursor")) return@transaction false
        if (rows(sql("scope_reusable_reading"), revision, reading).length() == 0) return@transaction false
        for (name in listOf("scope_reuse_text", "scope_reuse_normalized", "scope_reuse_normalized_complete", "scope_reuse_progress", "scope_text_done")) run(sql(name), revision, reading)
        true
    }
    fun scopeNormalizationNext(revision: String, reading: String): JSONObject {
        val records = rows(sql("scope_normalization_next"), revision, reading)
        return JSONObject().put("interval", if (records.length() == 0) JSONObject.NULL else records.getJSONObject(0).apply {
            put("start_offset", getLong("start_offset")); put("end_offset", getLong("end_offset"))
        })
    }
    fun scopeNormalizationRead(request: JSONObject): JSONObject {
        val after = request.opt("after")
        val records = rows(sql("scope_normalization_raw"), request.getString("revision"), request.getString("reading_ref"), request.getString("interval_key"), after, after)
        return JSONObject().put("chunk", if (records.length() == 0) JSONObject.NULL else records.getJSONObject(0).apply { put("start_offset", getLong("start_offset")) })
    }
    fun scopeNormalizationObservation(request: JSONObject): JSONObject = transaction {
        JSONObject().put("progress", scopeProgress())
            .put("interval", scopeNormalizationNext(request.getString("revision"), request.getString("reading_ref")).get("interval"))
            .put("chunk", scopeNormalizationRead(request).get("chunk"))
    }
    fun scopeNormalizationReset(request: JSONObject) = transaction {
        if (scopeProgress().optString("staging_revision") == request.getString("revision"))
            run(sql("scope_normalization_reset"), request.getString("revision"), request.getString("reading_ref"), request.getString("interval_key"))
    }
    fun scopeNormalized(request: JSONObject): Boolean = transaction {
        val revision = request.getString("revision"); val reading = request.getString("reading_ref"); val interval = request.getString("interval_key")
        val state = scopeProgress()
        if (state.optString("staging_revision") != revision) return@transaction state.optString("active_revision") == revision
        if (rows(sql("scope_normalized_is_complete"), revision, reading, interval).length() > 0) return@transaction true
        run(sql("scope_normalized_chunks"), revision, reading, interval, request.getJSONArray("chunks").toString())
        if (!request.isNull("normalized_length")) {
            val coverage = rows(sql("scope_normalized_coverage"), revision, reading, interval, request.getLong("normalized_length"))
            check(coverage.getJSONObject(0).getInt("accepted") == 1) { "scope normalization coverage is incomplete" }
            run(sql("scope_normalized_done"), revision, reading, interval)
        }
        true
    }
    fun scopeTextComplete(revision: String, reading: String): Boolean = transaction {
        val state = scopeProgress()
        if (state.optString("staging_revision") != revision || state.optString("reading_ref") != reading || !state.getBoolean("raw_complete") || !scopeNormalizationNext(revision, reading).isNull("interval")) return@transaction false
        run(sql("scope_text_done"), revision, reading)
        true
    }
    fun scopePublish(revision: String, expectedStoreRevision: String): Boolean = transaction {
        if (replica().getString("store_revision") != expectedStoreRevision) return@transaction false
        val state = scopeProgress()
        if (state.optString("active_revision") == revision && state.isNull("staging_revision")) return@transaction true
        if (state.optString("staging_revision") != revision || !state.getBoolean("metadata_complete") || !state.isNull("reading_ref")) return@transaction false
        run(sql("scope_publish")); run(sql("scope_readmitted")); pruneScope(); run(sql("scope_changed"))
        true
    }
    fun searchRead(params: JSONArray, planKey: String): JSONObject {
        require(replica().getBoolean("provisioning_complete"))
        require(planKey.startsWith("search_read:") && queries.containsKey(planKey) && params.length() <= 100)
        return JSONObject().put("rows", readPlan(planKey, *Array(params.length()) { params.opt(it) }))
    }
    fun searchMatch(text: String, expression: String): JSONObject {
        run(sql("search_match_create")); run(sql("search_match_clear"))
        return try {
            run(sql("search_match_insert"), text)
            val found = rows(sql("search_match_read"), expression)
            JSONObject().put("score", if (found.length() == 0) JSONObject.NULL else found.getJSONObject(0).getDouble("score"))
        } finally { run(sql("search_match_clear")) }
    }
    /** Transport-only partitions of one closed outline proof. No result or cursor is retained. */
    fun outlineRead(request: JSONObject): JSONObject {
        val replica = replica()
        require(replica.getBoolean("provisioning_complete"))
        val revision = replica.getString("store_revision")
        val result = JSONObject().put("revision", revision).put("command_seq", replica.getString("command_seq"))
        if (!request.isNull("revision") && request.getString("revision") != revision) return result
        val plan = request.getJSONObject("plan")
        val key = plan.getString("plan_key")
        val params = plan.getJSONArray("params")
        require(key.startsWith("outline_windows:") && queries.containsKey(key) && params.length() <= 100)
        val records = readPlan(key, *Array(params.length()) { params.opt(it) })
        return packRecords(result, request.getInt("start"), records.length(), reduce = { record ->
            require(record.getString("part") == "resource")
            val projection = record.getJSONObject("value_json")
            // Keep only the facts needed to locate and disclose the structural slot.
            for (field in listOf("title", "body_pm_json", "body_text", "source_publication", "selection", "excerpt", "capture_revision", "color", "work")) {
                projection.put(field, JSONObject.NULL)
            }
            projection.put("embedded_refs", JSONArray())
            record.put("oversized", true)
        }) { index ->
            val record = records.getJSONObject(index)
            if (!record.isNull("value_json")) record.put("value_json", JSONObject(record.getString("value_json")))
            record
        }
    }
    fun releaseIndexOrders(tokens: List<String>) {
        run("DELETE FROM captured_index_orders WHERE token IN (SELECT value FROM json_each(?))", JSONArray(tokens).toString())
    }
    fun query(query: JSONObject, plans: JSONArray): JSONObject {
        val replica = replica()
        require(replica.getBoolean("provisioning_complete"))
        val kind = query.getString("kind")
        require(plans.length() == 1)
        fun read(index: Int): JSONArray {
            val plan = plans.getJSONObject(index)
            val key = plan.getString("plan_key"); val params = plan.getJSONArray("params")
            require(key.startsWith("$kind:") && queries.containsKey(key) && params.length() <= 100)
            return readPlan(key, *Array(params.length()) { params.opt(it) })
        }
        val result = JSONObject().put("store_revision", replica.getString("store_revision"))
        if (kind == "cards_due") return result.put("cards_due", JSONObject(read(0).getJSONObject(0).getString("register")))
        val captured = isCapturedIndexKind(kind)
        if (captured || kind in listOf("outline_filter", "work_row", "daily_index")) {
            val field = if (isWorkRegisterKind(kind) || kind == "work_row") "work_index" else kind
            if (!query.isNull("expected_revision") && replica.getString("store_revision") != query.getString("expected_revision")) return result.put(field, JSONObject().put("kind", "changed"))
            if (!literalsComplete && (kind == "page_register" || kind == "outline_filter") && query.getString("text").isNotBlank()) {
                if (rows(sql("literal_missing")).length() > 0) return JSONObject().put("literal_repair", true)
                literalsComplete = true
            }
            if (captured) {
                when (query.getJSONObject("at").getString("kind")) {
                    "retain" -> { read(0); return result.put(field, JSONObject().put("kind", "retained")) }
                    "release" -> { read(0); return result.put(field, JSONObject.NULL) }
                }
            }
            val record = read(0).getJSONObject(0)
            if (kind != "outline_filter") return result.put(field, JSONObject(record.getString("register")))
            val raw = JSONArray(record.getString("items"))
            val items = JSONArray()
            for (index in 0 until raw.length()) {
                val row = raw.getJSONArray(index)
                items.put(JSONObject().put("link_id", row.getString(0)).put("other_ref", row.getString(1)).put("matched", row.getInt(2) == 1))
            }
            val total = record.getInt("total")
            return result.put(field, JSONObject().put("kind", "range").put("items", items).put("start", query.getInt("start")).put("total", total))
        }
        if (kind == "habit_days") {
            val dates = read(0)
            return result.put(kind, JSONArray().apply { for (index in 0 until dates.length()) put(dates.getJSONObject(index).getString("local_date")) })
        }
        if (kind == "latest_habit_date") return result.put(kind, read(0).getJSONObject(0).get("local_date"))
        if (kind == "register_label") {
            val row = read(0).optJSONObject(0) ?: return result.put(kind, JSONObject.NULL)
            return result.put(kind, JSONObject().put("label", row.get("label")).put("oversized", row.getInt("oversized") == 1))
        }
        val records = read(0)
        if (kind == "outline_children") {
            val children = JSONArray()
            for (index in 0 until records.length()) {
                val row = records.getJSONObject(index)
                children.put(if (row.isNull("child_available")) JSONObject.NULL else row.getInt("child_available") == 1)
            }
            return result.put("children", children)
        }
        if (kind == "binding") return result.put("binding_id", if (records.length() == 0) JSONObject.NULL else records.getJSONObject(0).getString("binding_id"))
        if (kind == "positions") {
            val positions = JSONArray()
            for (index in 0 until records.length()) positions.put(JSONObject(records.getJSONObject(index).getString("position_json")))
            val at = query.getJSONObject("at")
            val cursor: Any = if (at.getString("kind") == "tie" && positions.length() == minOf(100, at.getInt("limit")) && positions.length() > 0) records.getJSONObject(records.length() - 1).getString("cursor_json") else JSONObject.NULL
            return result.put("positions", positions).put("next_cursor", cursor)
        }
        val output = JSONArray()
        val rowCount = records.length()
        for (index in 0 until rowCount) {
            val row = records.getJSONObject(index)
            output.put(JSONObject().put("resource", JSONObject(row.getString("projection_json"))).put("link", if (row.isNull("link_json")) JSONObject.NULL else JSONObject(row.getString("link_json"))).put("match_text", JSONObject.NULL).put("activation_ref", JSONObject.NULL).put("matched_field", JSONObject.NULL).put("activation_field", JSONObject.NULL))
        }
        var cursor: Any = JSONObject.NULL
        val more = query.has("limit") && rowCount == minOf(100, query.getInt("limit"))
        if (more && rowCount > 0) {
            val last = output.getJSONObject(rowCount - 1)
            val record = records.getJSONObject(rowCount - 1)
            cursor = if (record.has("cursor_json")) record.getString("cursor_json") else last.getJSONObject("resource").getString("ref")
        }
        return result.put("rows", output).put("next_cursor", cursor).put("scope_available", true)
    }
    fun close() {
        var failure: Throwable? = null
        for (plan in queries.values) {
            val statement = plan.statement ?: continue
            plan.statement = null
            try { statement.close() } catch (error: Throwable) {
                if (failure == null) failure = error else failure.addSuppressed(error)
            }
        }
        try { connection.close() } catch (error: Throwable) {
            if (failure == null) failure = error else failure.addSuppressed(error)
        }
        failure?.let { throw it }
    }
}
