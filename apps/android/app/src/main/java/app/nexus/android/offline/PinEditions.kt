package app.nexus.android.offline

import app.nexus.android.DeviceSession
import app.nexus.android.LocalStateError
import app.nexus.android.NexusOriginClient
import app.nexus.android.NexusOriginError
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FilterInputStream
import java.io.IOException
import java.io.InputStream
import java.util.UUID

internal data class PinBody(val length: Long, val mime: String, val stream: InputStream)

private val digestPattern = Regex("[0-9a-f]{64}")
private val refPattern = Regex("(media|x_capture):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
private val selections = setOf("publication", "episode", "transcript")
private fun JSONArray.objects() = (0 until length()).map(::getJSONObject)
private fun JSONObject.records() = keys().asSequence().map(::getJSONObject).toList()
private fun JSONObject.optional(key: String) = if (isNull(key)) null else getString(key)
private fun JSONObject.components() = getJSONArray("components").objects()
private fun key(ref: String, selection: String): String {
    require(ref.matches(refPattern) && selection in selections)
    return "$ref/$selection"
}

/** Immutable objects and leased editions. All durable pointers live in OfflineStore's atomic
 * account index. No network read holds its lock. A new pin always gets a new intent identity. */
internal class PinEditions(
    root: File,
    private val lock: Any,
    private val rows: () -> JSONObject,
    private val account: () -> UUID,
    private val update: ((JSONObject) -> Unit) -> Unit,
    private val commitChecked: (String?, (JSONObject) -> Unit) -> Unit,
    private val legacy: LegacyDownloads,
    private val context: android.content.Context,
) {
    private val objects = File(root, "objects")
    private val staging = File(root, "pin-staging")
    private val checks = Mutex()
    private val transfers = Mutex()
    private val leases = mutableMapOf<UUID, JSONObject>()
    private val validDocuments = mutableMapOf<UUID, () -> Boolean>()
    private val deniedScopes = mutableSetOf<Pair<String,String>>()
    private val streams = mutableMapOf<UUID, MutableSet<InputStream>>()

    fun index() = synchronized(lock) { JSONArray(rows().records().map { pin ->
        val manifest = pin.optJSONObject("manifest")
        JSONObject().apply {
            for (field in listOf("ref","selection","intent_id","title","state","error")) put(field, pin.get(field))
            for (field in listOf("edition","overlay","scope","manifest_id")) put(field, manifest?.get(field) ?: JSONObject.NULL)
        }
    }) }

    fun pin(ref: String, selection: String, title: String) = synchronized(lock) {
        val key = key(ref, selection)
        require(title.length <= 16 * 1024)
        if (!rows().has(key)) update { table ->
            table.put(key, JSONObject().put("ref", ref).put("selection", selection).put("title", title)
                .put("intent_id", UUID.randomUUID().toString()).put("state", "queued").put("error", JSONObject.NULL))
        }
    }

    fun remove(ref: String, selection: String, intent: String, retry: Boolean) = synchronized(lock) {
        val key = key(ref, selection)
        if (rows().optJSONObject(key)?.getString("intent_id") != intent) return@synchronized
        update { table ->
            if (retry) table.getJSONObject(key).put("repair",true).put("state","queued").put("error",JSONObject.NULL)
            else table.remove(key)
        }
        if (!retry) collect()
    }

    fun lease(ref: String, selection: String, edition: String, id: UUID, valid: () -> Boolean): Boolean = synchronized(lock) {
        val current = rows().optJSONObject(key(ref, selection))?.optJSONObject("manifest") ?: return false
        if ((ref to current.getString("scope")) in deniedScopes || !valid() || current.getString("edition") != edition || id in leases) return false
        leases[id] = current
        validDocuments[id] = valid
        true
    }

    fun held(id: UUID): Boolean = synchronized(lock) { id in leases }

    fun release(id: UUID) = synchronized(lock) {
        validDocuments.remove(id)
        if (leases.remove(id) != null) {
            streams.remove(id)?.toList()?.forEach(InputStream::close)
            collect()
        }
    }

    fun retire() = synchronized(lock) {
        leases.clear()
        validDocuments.clear()
        deniedScopes.clear()
        streams.values.flatMap { it.toList() }.forEach(InputStream::close)
        streams.clear()
    }

    fun open(owner: UUID, id: UUID, edition: String, member: String?): PinBody? = synchronized(lock) {
        val manifest = leases[id] ?: return null
        if (validDocuments[id]?.invoke() == false || account() != owner || manifest.getString("account_id") != owner.toString() || manifest.getString("edition") != edition) return null
        val body = if (member == null) {
            val bytes = JSONObject().put("data", manifest).toString().toByteArray()
            PinBody(bytes.size.toLong(), "application/json", ByteArrayInputStream(bytes))
        } else {
            val component = manifest.components().firstOrNull { it.getString("key") == member && it.getString("coverage") == "present" } ?: return null
            val file = file(component)
            if (!file.isFile || file.length() != component.getLong("byte_count")) {
                val rowKey = key(manifest.getString("ref"),manifest.getString("selection"))
                if (rows().optJSONObject(rowKey)?.optJSONObject("manifest")?.getString("manifest_id") == manifest.getString("manifest_id"))
                    update { it.getJSONObject(rowKey).put("state","failed").put("error","Invalid") }
                throw IOException("saved member is missing")
            }
            PinBody(file.length(), component.getString("mime"), file.inputStream())
        }
        val stream = object : FilterInputStream(body.stream) {
            fun requireLease() {
                if (validDocuments[id]?.invoke() == false || leases[id] !== manifest || DeviceSession.current()?.accountId() != owner) throw IOException("edition retired")
            }
            override fun read() = synchronized(lock) { requireLease(); super.read() }
            override fun read(bytes: ByteArray, offset: Int, size: Int) = synchronized(lock) { requireLease(); super.read(bytes, offset, size) }
            override fun skip(count: Long) = synchronized(lock) { requireLease(); super.skip(count) }
            override fun close() = synchronized(lock) { streams[id]?.remove(this); super.close() }
        }
        streams.getOrPut(id) { mutableSetOf() }.add(stream)
        body.copy(stream = stream)
    }

    fun openEpisode(mediaId: UUID): EpisodeLease? = synchronized(lock) {
        val owner = account()
        val ref = "media:$mediaId"
        val manifest = rows().optJSONObject(key(ref,"episode"))?.optJSONObject("manifest") ?: return null
        if ((ref to manifest.getString("scope")) in deniedScopes) return null
        val components = manifest.components().filter { it.getString("coverage") == "present" }
        val audio = components.singleOrNull { it.getString("role") == "audio" } ?: return null
        val episode = components.singleOrNull { it.getString("role") == "episode" } ?: return null
        try {
            val bytes = file(audio)
            if (!bytes.isFile || bytes.length() != audio.getLong("byte_count")) throw IOException("recording missing")
            val capture = JSONObject(file(episode).readText()).getJSONObject("data")
            val id = UUID.randomUUID()
            val packageId = legacy.packageId(owner,manifest) ?: UUID.nameUUIDFromBytes(manifest.getString("edition").toByteArray())
            val lease = EpisodeLease(packageId,bytes,capture.getJSONObject("rendition"),capture.getJSONObject("playback_baseline"),
                components.firstOrNull { it.getString("role") == "artwork" }?.let(::file), null,
                { held(id) && DeviceSession.current()?.accountId() == owner }, { release(id) })
            leases[id] = manifest
            lease
        } catch (failure: Exception) { throw LocalStateError("E_LOCAL_CONTENT_INVALID","downloaded recording needs repair") }
    }

    private fun file(component: JSONObject): File {
        val digest = component.getString("digest")
        require(digest.matches(digestPattern))
        return File(objects, digest)
    }

    private fun collect() {
        val keep = mutableSetOf<String>()
        (rows().records().flatMap { listOfNotNull(it.optJSONObject("manifest"), it.optJSONObject("suspended"), it.optJSONObject("staged_manifest")) } + leases.values).forEach { m ->
            m.components().forEach { it.optional("digest")?.let(keep::add) }
        }
        val activeIntents = rows().records().map { it.getString("intent_id") }.toSet()
        staging.listFiles()?.filter { it.name !in activeIntents }?.forEach { if (!it.deleteRecursively()) throw IOException("obsolete staging could not be removed") }
        objects.listFiles()?.filter { it.name !in keep }?.forEach { if (!it.delete()) throw IOException("unused download object could not be removed") }
    }

    fun recover() = synchronized(lock) {
        for (pin in rows().records()) {
            pin.optJSONObject("manifest")?.let { installed ->
                val owner = UUID.fromString(installed.getString("account_id"))
                legacy.importPositions(context,owner,installed)
                legacy.finishImport(owner,installed,::file)
            }
            val m = pin.optJSONObject("staged_manifest") ?: continue
            val owner = UUID.fromString(m.getString("account_id"))
            val intent = pin.getString("intent_id")
            val verified = legacy.proven(owner,m,intent)
            if (verified.isEmpty()) continue
            // This is an already verified migration. Hard-link immutable originals on this
            // private filesystem. The original survives until its cursor and package are settled.
            if (!objects.isDirectory && !objects.mkdirs()) throw IOException("cannot create download objects")
            for (c in m.components().filter { it.getString("coverage") == "present" }) {
                val dest = file(c)
                val source = verified[c.getString("key")] ?: continue
                if (!dest.exists()) java.nio.file.Files.createLink(dest.toPath(),source.toPath())
            }
            syncDirectory(objects)
            if (m.components().all { it.getString("coverage") != "present" ||
                    (file(it).isFile && file(it).length() == it.getLong("byte_count") && digest(file(it)) == it.getString("digest")) } &&
                !(coverage(m) == "partial" && pin.has("manifest"))) {
                commit(key(pin.getString("ref"),pin.getString("selection")),m)
            }
        }
        collect()
    }

    private fun commit(key: String, m: JSONObject) {
        val owner = UUID.fromString(m.getString("account_id"))
        update { table ->
            table.getJSONObject(key).apply {
                remove("head")
                remove("staged_manifest")
                remove("suspended")
                put("title",m.getString("title"))
                put("manifest",m)
                put("state",coverage(m))
                put("error",JSONObject.NULL)
            }
        }
        deniedScopes.remove(m.getString("ref") to m.getString("scope"))
        legacy.importPositions(context,owner,m)
        legacy.finishImport(owner,m,::file)
    }

    private data class Desired(val key: String, val intent: String?, val manifest: JSONObject?, val ref: String, val selection: String,val repair: Boolean = false) {
        fun request() = JSONObject().put("ref", ref).put("selection", selection)
            .put("known_edition", manifest?.get("edition") ?: JSONObject.NULL)
            .put("known_overlay", manifest?.get("overlay") ?: JSONObject.NULL)
            .put("installed_scope", manifest?.get("scope") ?: JSONObject.NULL).apply { if (repair) put("repair",true) }
    }

    suspend fun check(origin: NexusOriginClient): Boolean = checks.withLock {
        val owner = account()
        val desired = synchronized(lock) {
            val desired = rows().records().mapTo(mutableListOf()) {
                Desired(key(it.getString("ref"), it.getString("selection")), it.getString("intent_id"), it.optJSONObject("manifest") ?: it.optJSONObject("suspended"), it.getString("ref"), it.getString("selection"),it.optBoolean("repair"))
            }
            for (m in leases.values.distinctBy { it.getString("manifest_id") }) {
                if (desired.none { it.manifest?.getString("manifest_id") == m.getString("manifest_id") })
                    desired += Desired(key(m.getString("ref"),m.getString("selection")), null, m, m.getString("ref"), m.getString("selection"))
            }
            desired
        }
        var pending = false
        for (batch in desired.chunked(64)) {
            val answers = origin.checkPins(owner, JSONArray(batch.map { it.request() })).objects()
            require(answers.size == batch.size)
            for ((entry, answer) in batch.zip(answers)) synchronized(lock) {
                if (account() != owner) return@withLock false
                require(answer.getString("ref") == entry.ref && answer.getString("selection") == entry.selection)
                val status = answer.getString("status")
                require(status in setOf("withdrawn","unchanged","pending","changed"))
                val scope = entry.manifest?.getString("scope")
                val suspendScope = scope != null && (answer.isNull("installed_scope_allowed") || !answer.getBoolean("installed_scope_allowed"))
                val row = rows().optJSONObject(entry.key)
                val sameIntent = row != null && row.getString("intent_id") == entry.intent
                val current = row?.optJSONObject("manifest") ?: row?.optJSONObject("suspended")
                val sameManifest = current?.getString("manifest_id") == entry.manifest?.getString("manifest_id")
                // Withdrawal covers this intent, including a candidate that won a concurrent
                // promotion. Scope denial covers whichever edition still bears that scope.
                val mutate = sameIntent && (status == "withdrawn" || sameManifest ||
                    suspendScope && current?.getString("scope") == scope)
                val affected = leases.filterValues { it.getString("ref") == entry.ref && it.getString("selection") == entry.selection &&
                    (status == "withdrawn" || suspendScope && it.getString("scope") == scope) }.keys.toList()
                if (scope != null && (status == "withdrawn" || suspendScope)) deniedScopes.add(entry.ref to scope)
                if (scope != null && status != "withdrawn" && answer.optBoolean("installed_scope_allowed")) deniedScopes.remove(entry.ref to scope)
                for (lease in affected) { validDocuments.remove(lease); leases.remove(lease); streams.remove(lease)?.toList()?.forEach(InputStream::close) }
                pending = pending || status == "pending"
                if (mutate || affected.isNotEmpty()) {
                    // Unchanged complete and partial editions retain exactly the same pointer.
                    val retryLocal = sameIntent && row!!.getString("state") == "queued" && row.has("manifest") && !row.has("head")
                    if (mutate && affected.isEmpty() && !entry.repair && !retryLocal && !suspendScope && !row!!.has("suspended") &&
                        (status in setOf("unchanged","pending") || status == "changed" &&
                            answer.getJSONObject("head").getString("manifest_id") == row.optJSONObject("head")?.getString("manifest_id")))
                        return@synchronized
                    val cleanup = if (status == "withdrawn" || suspendScope && !answer.isNull("installed_scope_allowed")) entry.key else null
                    commitChecked(cleanup) { table ->
                        if (!mutate) return@commitChecked
                        val current = table.getJSONObject(entry.key)
                        if (entry.repair) current.remove("repair")
                        when {
                            status == "withdrawn" -> table.remove(entry.key)
                            else -> {
                                if (suspendScope) {
                                    val previous = current.optJSONObject("manifest") ?: current.optJSONObject("suspended")
                                    if (answer.isNull("installed_scope_allowed")) current.put("suspended",previous)
                                    else current.remove("suspended")
                                    current.remove("manifest")
                                    if (status != "changed" || current.optJSONObject("head")?.getString("manifest_id") != answer.getJSONObject("head").getString("manifest_id")) {
                                        current.remove("staged_manifest")
                                        current.remove("head")
                                    }
                                    if (!current.has("head")) current.put("state","queued")
                                    current.put("error",if (answer.isNull("installed_scope_allowed")) "unverified_access" else JSONObject.NULL)
                                } else if (current.has("suspended") && answer.optBoolean("installed_scope_allowed")) {
                                    current.put("manifest",current.remove("suspended"))
                                    current.put("state",coverage(current.getJSONObject("manifest"))).put("error",JSONObject.NULL)
                                }
                                if (status == "changed") {
                                    val head = answer.getJSONObject("head")
                                    if (current.optJSONObject("head")?.getString("manifest_id") != head.getString("manifest_id")) {
                                        current.remove("staged_manifest"); current.put("head",head).put("state","queued").put("error", JSONObject.NULL)
                                    }
                                }
                                if (status == "unchanged" && current.has("manifest") && !current.has("head")) {
                                    if (entry.repair || retryLocal) {
                                        val issued = entry.manifest!!
                                        current.put("head",JSONObject().apply {
                                            for (field in listOf("manifest_id","edition","scope","overlay")) put(field,issued.get(field))
                                        }).put("state","queued")
                                    } else if (current.getString("state") != "failed") current.put("state",coverage(current.getJSONObject("manifest")))
                                }
                            }
                        }
                    }
                    collect()
                }
            }
        }
        pending
    }

    fun hasTransfer() = synchronized(lock) { rows().records().any { it.has("head") && it.getString("state") in setOf("queued","downloading") } }

    private fun coverage(m: JSONObject) = if (m.components().any { it.getString("coverage") == "unavailable" }) "partial" else "ready"

    /** Each candidate is fenced by the captured account, intent and server head. A failed
     * replacement keeps the previous edition; already verified members survive retries. */
    suspend fun transfer(origin: NexusOriginClient) = transfers.withLock {
        val owner = account()
        val plan = synchronized(lock) { rows().records().filter { it.has("head") && it.getString("state") in setOf("queued","downloading") } }
        for (row in plan) {
            val ref = row.getString("ref"); val selection = row.getString("selection"); val key = key(ref,selection)
            val head = row.getJSONObject("head"); val id = head.getString("manifest_id")
            fun current() = account() == owner && rows().optJSONObject(key)?.let {
                it.getString("intent_id") == row.getString("intent_id") && it.optJSONObject("head")?.getString("manifest_id") == id
            } == true
            try {
                val m = origin.pinManifest(owner, ref, selection, id)
                require(m.getInt("format") == 1 && m.getString("account_id") == owner.toString() && m.getString("ref") == ref && m.getString("selection") == selection)
                require(listOf("manifest_id","edition","overlay","scope").all { head.getString(it) == m.getString(it) })
                val components = m.components()
                require(components.map { it.getString("key") }.toSet().size == components.size)
                for (c in components) {
                    require(c.getString("key").matches(digestPattern) && c.getString("coverage") in setOf("present","absent","external","unavailable"))
                    if (c.getString("coverage") == "present") { file(c); require(c.getLong("byte_count") >= 0); c.getString("mime") }
                }
                synchronized(lock) {
                    if (current()) update { it.getJSONObject(key).put("staged_manifest",m).put("state","downloading") }
                }
                val intent = row.getString("intent_id")
                val original = legacy.verify(origin,owner,m,intent)
                val local = JSONObject(m.toString())
                for (component in components.filter { it.getString("coverage") == "present" }) {
                    if (!synchronized(lock) { current() }) break
                    try {
                        installMember(origin,owner,id,intent,component,original[component.getString("key")],::current)
                    } catch (failure: Exception) {
                        if (failure is CancellationException || row.has("manifest") || failure is NexusOriginError && failure.status in setOf(401,403,409,426) ||
                            component.getString("role") in setOf("detail","episode","audio","reader","pdf")) throw failure
                        local.components().first { it.getString("key") == component.getString("key") }
                            .put("coverage","unavailable").put("digest",JSONObject.NULL).put("byte_count",JSONObject.NULL).put("mime",JSONObject.NULL)
                    }
                }
                synchronized(lock) {
                    if (current()) {
                        if (coverage(local) == "partial" && rows().getJSONObject(key).has("manifest") &&
                            rows().getJSONObject(key).getJSONObject("manifest").getString("manifest_id") != id)
                            throw LocalStateError("Incomplete","updated edition has missing members")
                        commit(key,local)
                        if (coverage(local) == "ready") File(staging,intent).deleteRecursively()
                        collect()
                    }
                }
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                val reason = when (e) {
                    is LocalStateError -> e.code
                    is NexusOriginError -> when (e.status) { 401,403 -> "AuthorizationRequired"; 409 -> "Changed"; else -> "Server" }
                    is IOException -> "Network"
                    else -> "Invalid"
                }
                synchronized(lock) {
                    if (current()) update { it.getJSONObject(key).put("state","failed").put("error",reason) }
                }
            }
        }
    }

    private suspend fun installMember(origin: NexusOriginClient, owner: UUID, id: String, intent: String,
                                      component: JSONObject, saved: File?, current: () -> Boolean) {
        val target = file(component)
        val size = component.getLong("byte_count")
        if (target.isFile && target.length() == size && digest(target) == target.name) return
        val directory = File(staging,intent)
        if (!directory.isDirectory && !directory.mkdirs()) throw IOException("cannot create download staging")
        val tmp = File(directory,target.name)
        if (tmp.length() > size && !tmp.delete()) throw IOException("cannot discard invalid extent")
        if (directory.usableSpace - (size - tmp.length()) < RESERVE_BYTES) throw LocalStateError("Storage", "insufficient storage")
        try {
            if (saved != null) {
                tmp.outputStream().use { out -> saved.inputStream().use { it.copyTo(out) }; out.fd.sync() }
            } else if (!tmp.isFile || tmp.length() != size) {
                val offset = tmp.length()
                java.io.FileOutputStream(tmp,true).use { out ->
                    origin.pinComponent(owner,id,component.getString("key"),target.name,size,offset,out)
                    out.fd.sync()
                }
            }
            if (component.getString("role") == "audio") inspectAudio(context,tmp)
            if (tmp.length() != size || digest(tmp) != target.name) throw LocalStateError("Invalid", "downloaded member does not match manifest")
            if (component.getString("mime").substringBefore(';') == "application/json") {
                // Android's JSON reader validates incrementally, including very large epub bodies.
                android.util.JsonReader(tmp.bufferedReader()).use {
                    require(it.peek() == android.util.JsonToken.BEGIN_OBJECT); it.skipValue()
                    require(it.peek() == android.util.JsonToken.END_DOCUMENT)
                }
            }
            synchronized(lock) {
                if (current()) {
                    if (!objects.isDirectory && !objects.mkdirs()) throw IOException("cannot create download objects")
                    if (!tmp.renameTo(target)) throw IOException("cannot publish download object")
                    syncDirectory(objects)
                }
            }
        } catch (invalid: LocalStateError) {
            if (invalid.code == "Invalid") tmp.delete()
            throw invalid
        }
    }
}
