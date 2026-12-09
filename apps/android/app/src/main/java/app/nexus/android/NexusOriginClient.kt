package app.nexus.android

import android.os.Handler
import android.os.Looper
import android.webkit.CookieManager
import app.nexus.android.authored.AUTHORED_FORMAT_REVISION
import app.nexus.android.authored.AuthoredImage
import app.nexus.android.authored.ImageMime
import app.nexus.android.authored.imageHash
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import okhttp3.Call
import okhttp3.Callback
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okio.Buffer
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.io.File
import java.io.ByteArrayOutputStream
import java.io.OutputStream
import java.util.UUID
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

internal const val NEXUS_ORIGIN_CALL_DEADLINE_MS = 20_000L
private const val PIN_TRANSFER_TIMEOUT_MINUTES = 15L
// a lectern answer carries at most 2,000 rows
private const val MAX_ORIGIN_RESPONSE_BYTES = 4 * 1024 * 1024L

internal class NexusNetworkError(cause: IOException) : IOException("could not connect to nexus", cause)

internal class NexusOriginResponse(
    val status: Int,
    val body: String,
)

internal interface NexusCookieStore {
    fun cookiesFor(url: String): String?
    suspend fun install(url: String, setCookie: String, current: () -> Boolean)
    fun flush()
}

private class WebViewCookieStore : NexusCookieStore {
    // The service may construct its transport in onCreate, where cookie/auth
    // access is forbidden. Resolve the WebView cookie owner only for a request.
    private val manager: CookieManager by lazy(LazyThreadSafetyMode.NONE) {
        CookieManager.getInstance()
    }
    private val mainHandler = Handler(Looper.getMainLooper())

    override fun cookiesFor(url: String): String? = manager.getCookie(url)

    override suspend fun install(url: String, setCookie: String, current: () -> Boolean) = withContext(NonCancellable) {
        suspendCancellableCoroutine { continuation ->
            val posted = mainHandler.post {
                if (!current()) {
                    if (continuation.isActive) continuation.resumeWithException(IOException("retired credential operation"))
                    return@post
                }
                manager.setCookie(url, setCookie) { accepted ->
                    if (!continuation.isActive) {
                        return@setCookie
                    }
                    if (accepted && current()) {
                        continuation.resume(Unit)
                    } else {
                        continuation.resumeWithException(
                            IOException("WebView rejected owned-origin cookie"),
                        )
                    }
                }
            }
            if (!posted && continuation.isActive) {
                continuation.resumeWithException(
                    IOException("WebView cookie acknowledgement could not be scheduled"),
                )
            }
        }

    }

    override fun flush() {
        manager.flush()
    }
}

/** A non-2xx answer from the origin, with its envelope error code and details when it has them. */
internal class NexusOriginError(
    val status: Int,
    val code: String?,
    val details: JSONObject? = null,
) : Exception("origin $status $code")

/**
 * The only authenticated native HTTP boundary. Callers choose among fixed BFF
 * operations; they cannot supply a host, path, or headers. `http` lets a job
 * bind the calls to its granted network; the origin policy is applied on top.
 */
internal class NexusOriginClient(
    baseUrl: String = BuildConfig.NEXUS_BASE_URL,
    private val cookies: NexusCookieStore = WebViewCookieStore(),
    http: OkHttpClient = OkHttpClient(),
) {
    private val base: HttpUrl = baseUrl.toHttpUrl()
    private val origin = base.newBuilder()
        .encodedPath("/")
        .build()
        .toString()
        .removeSuffix("/")
    private val client = http.newBuilder()
        .callTimeout(NEXUS_ORIGIN_CALL_DEADLINE_MS, TimeUnit.MILLISECONDS)
        .connectTimeout(NEXUS_ORIGIN_CALL_DEADLINE_MS, TimeUnit.MILLISECONDS)
        .readTimeout(NEXUS_ORIGIN_CALL_DEADLINE_MS, TimeUnit.MILLISECONDS)
        .writeTimeout(NEXUS_ORIGIN_CALL_DEADLINE_MS, TimeUnit.MILLISECONDS)
        .followRedirects(false)
        .followSslRedirects(false)
        .build()
    private val componentClient = client.newBuilder()
        .callTimeout(PIN_TRANSFER_TIMEOUT_MINUTES, TimeUnit.MINUTES)
        .readTimeout(PIN_TRANSFER_TIMEOUT_MINUTES, TimeUnit.MINUTES)
        .build()
    private val catalogClient = client.newBuilder()
        .callTimeout(120, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .build()
    private val imageUploadClient = client.newBuilder()
        .callTimeout(240, TimeUnit.SECONDS)
        .writeTimeout(45, TimeUnit.SECONDS)
        .build()

    init {
        require(base.username.isEmpty() && base.password.isEmpty())
        require(base.encodedPath == "/" && base.query == null && base.fragment == null)
        require(base.scheme == "http" || base.scheme == "https")
    }

    /** Credential effects are used only by DeviceSession's serialized lane. Ordinary calls never install cookies. */
    suspend fun bootstrap(current: () -> Boolean): JSONObject =
        credential(Request.Builder().url(api("native", "bootstrap")).get(), current).getJSONObject("data")

    suspend fun handoff(code: String, verifier: String, expectedAccount: String?, current: () -> Boolean) {
        credential(Request.Builder().url(api("native", "session", "handoff"))
            .post(JSONObject().put("code", code).put("verifier", verifier)
                .put("expected_account_id", expectedAccount ?: JSONObject.NULL).toString().toRequestBody(JSON)), current)
    }

    suspend fun emailChange(email: String, current: () -> Boolean): JSONObject =
        credential(Request.Builder().url(api("me", "email-change"))
            .post(JSONObject().put("email", email).toString().toRequestBody(JSON)), current)

    suspend fun identities(current: () -> Boolean): JSONObject =
        credential(Request.Builder().url(api("me", "identities")).get(), current)

    suspend fun deleteIdentity(id: String, current: () -> Boolean): JSONObject =
        credential(Request.Builder().url(api("me", "identities", id)).delete(), current)

    /** Token minting never sends or installs app cookies. The current attempt owns redemption. */
    suspend fun google(idToken: String, nonce: String, challenge: String): String {
        val response = execute(Request.Builder().url(base.resolve("/auth/native/google")!!)
            .post(JSONObject().put("id_token", idToken).put("nonce", nonce).put("hc", challenge)
                .toString().toRequestBody(JSON)), client, sendCookies = false)
        checkStatus(response)
        return JSONObject(response.body).getJSONObject("data").getString("code")
    }

    /** One bounded best effort with captured credentials; sign-out never installs a response cookie. */
    suspend fun signOut(cookie: String?) {
        val response = execute(Request.Builder().url(base.resolve("/auth/signout")!!)
            .post(ByteArray(0).toRequestBody(null)), client, sendCookies = false, capturedCookie = cookie)
        checkStatus(response)
    }

    fun capturedCookies(): String? = cookies.cookiesFor(origin)

    private suspend fun credential(request: Request.Builder, current: () -> Boolean): JSONObject {
        val response = execute(request, client, current = current, unlimited = true)
        checkStatus(response)
        return if (response.body.isEmpty()) JSONObject() else JSONObject(response.body)
    }

    private fun checkStatus(response: NexusOriginResponse) {
        if (response.status in 200..299) return
        val error = try { JSONObject(response.body).optJSONObject("error") } catch (_: JSONException) { null }
        throw NexusOriginError(response.status, error?.optString("code"), error?.optJSONObject("details"))
    }

    /** Complete metadata only; the caller owns staging and atomic publication. */
    suspend fun catalog(destination: OutputStream) {
        checkStatus(execute(Request.Builder().url(api("offline-catalog")).get(), catalogClient,
            destination = destination, destinationLimit = MAX_CATALOG_BYTES))
    }

    suspend fun authoredRegister(account: UUID, body: JSONObject): JSONObject = data(Request.Builder().url(api("authored", "replicas")).header("X-Nexus-Account", account.toString()).post(body.toString().toRequestBody(JSON)))
    suspend fun authoredPush(account: UUID, body: JSONObject): JSONObject = data(Request.Builder().url(api("authored", "changes")).header("X-Nexus-Account", account.toString()).post(body.toString().toRequestBody(JSON)))
    suspend fun authoredPull(account: UUID, after: String): JSONObject {
        require(after.toLong() >= 0)
        return data(Request.Builder().url(api("authored", "changes").newBuilder().addQueryParameter("after", after).addQueryParameter("format_revision", AUTHORED_FORMAT_REVISION.toString()).build()).header("X-Nexus-Account", account.toString()).get())
    }
    suspend fun authoredScopeInputs(account: UUID, body: JSONObject): JSONObject = data(Request.Builder().url(api("authored", "scope-inputs")).header("X-Nexus-Account", account.toString()).post(body.toString().toRequestBody(JSON)))
    suspend fun authoredScopeText(account: UUID, body: JSONObject): JSONObject = data(Request.Builder().url(api("authored", "scope-text")).header("X-Nexus-Account", account.toString()).post(body.toString().toRequestBody(JSON)))
    suspend fun authoredSnapshot(account: UUID, destination: OutputStream) {
        val snapshotClient = client.newBuilder().callTimeout(280, TimeUnit.SECONDS).readTimeout(280, TimeUnit.SECONDS).build()
        checkStatus(execute(Request.Builder().url(api("authored", "snapshot")).header("X-Nexus-Account", account.toString()).get(), snapshotClient, destination = destination, destinationLimit = Long.MAX_VALUE))
    }

    suspend fun putAuthoredImage(account: UUID, image: AuthoredImage) {
        val request = Request.Builder().url(api("authored", "images", image.id.toString()))
            .header("X-Nexus-Account", account.toString())
            .put(image.bytes.toRequestBody(image.mime.value.toMediaType()))
        val response = execute(request, imageUploadClient)
        checkStatus(response)
        if (response.status != 204) throw NexusNetworkError(IOException("invalid image receipt"))
    }

    suspend fun getAuthoredImage(account: UUID, id: UUID, width: Int, height: Int, sha256: String, limit: Int): AuthoredImage? {
        val request = Request.Builder().url(api("authored", "images", id.toString()))
            .header("X-Nexus-Account", account.toString()).header("Accept-Encoding", "identity").get()
        val output = ByteArrayOutputStream()
        lateinit var mime: ImageMime
        var length = 0L
        val response = execute(request, client, destination = output, destinationLimit = limit.toLong(),
            validateBody = { reply ->
                length = reply.body?.contentLength() ?: -1
                val detected = ImageMime.entries.firstOrNull { it.value == reply.header("Content-Type") }
                if (reply.code != 200 || length !in 1L..limit.toLong() || reply.header("ETag") != "\"$sha256\"" || detected == null ||
                    reply.header("X-Nexus-Image-Width")?.toIntOrNull() != width ||
                    reply.header("X-Nexus-Image-Height")?.toIntOrNull() != height)
                    throw NexusNetworkError(IOException("invalid image response"))
                mime = detected
            })
        if (response.status == 404) return null
        checkStatus(response)
        val bytes = output.toByteArray()
        if (bytes.size.toLong() != length || imageHash(bytes) != sha256)
            throw NexusNetworkError(IOException("image response failed its integrity check"))
        return AuthoredImage(id, mime, width, height, sha256, bytes)
    }

    suspend fun checkPins(account: UUID, entries: org.json.JSONArray): org.json.JSONArray =
        data(Request.Builder().url(api("pins", "check")).header("X-Nexus-Account", account.toString())
            .post(JSONObject().put("entries", entries).toString().toRequestBody(JSON))).getJSONArray("entries")

    suspend fun verifyMigration(account: UUID, body: JSONObject): JSONObject =
        data(Request.Builder().url(api("pins","migration","verify")).header("X-Nexus-Account",account.toString())
            .post(body.toString().toRequestBody(JSON)))

    suspend fun pinManifest(account: UUID, ref: String, selection: String, id: String): JSONObject =
        data(Request.Builder().url(api("pins", "manifest").newBuilder().addQueryParameter("ref", ref)
            .addQueryParameter("selection", selection).addQueryParameter("manifest_id", id).build())
            .header("X-Nexus-Account", account.toString()).get(), catalogClient)

    /** A resumable pin names immutable bytes by digest. Check the strong validator and the exact
     * returned extent before the caller writes any of this response into its staging file. */
    suspend fun pinComponent(account: UUID, manifestId: String, key: String, digest: String, size: Long, offset: Long, output: OutputStream) {
        val request = Request.Builder().url(api("pins", "component").newBuilder()
            .addQueryParameter("manifest_id", manifestId).addQueryParameter("key", key).build())
            .header("X-Nexus-Account", account.toString()).header("Accept-Encoding","identity").get()
        if (offset > 0) request.header("Range","bytes=$offset-").header("If-Range","\"$digest\"")
        checkStatus(execute(request, componentClient, destination = output, destinationLimit = size-offset, validateBody = { response ->
            val range = if (offset == 0L) null else "bytes $offset-${size-1}/$size"
            if (response.code != (if (offset == 0L) 200 else 206) || response.header("Content-Range") != range ||
                response.header("ETag") != "\"$digest\"" || response.body?.contentLength() != size-offset)
                throw LocalStateError("Invalid","component validator or byte range changed")
        }))
    }

    /** Fresh activation: presentation descriptor and canonical consumption observation. */
    suspend fun player(mediaId: UUID): JSONObject =
        data(Request.Builder().url(api("media", mediaId.toString(), "player")).get())

    /** Canonical observation; an accessible stale fence returns it in `details.current`. */
    suspend fun putListening(mediaId: UUID, body: JSONObject): JSONObject =
        data(Request.Builder().url(api("media", mediaId.toString(), "listening-state"))
            .put(body.toString().toRequestBody(JSON)))

    /** Bind observed spans at capture time. Only the BFF's current cookie admits them on delivery. */
    fun activityBinding(account: UUID): String? {
        val id = cookies.cookiesFor(origin)?.split(';')?.map { it.trim() }
            ?.firstOrNull { it.startsWith("nx_device=") }?.substringAfter('=')?.takeIf { it.isNotEmpty() } ?: return null
        val uuid = java.nio.ByteBuffer.allocate(16).putLong(account.mostSignificantBits).putLong(account.leastSignificantBits).array()
        return java.security.MessageDigest.getInstance("SHA-256").digest(uuid + id.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    }

    suspend fun postActivity(body: JSONObject): JSONArray =
        data(Request.Builder().url(api("consumption", "activity")).post(body.toString().toRequestBody(JSON))).getJSONArray("receipts")

    /** Receipt observes the terminal sample; local queue continuation has its own owner. */
    suspend fun settleNaturalEnd(mediaId: UUID, body: JSONObject): JSONObject =
        data(Request.Builder().url(api("media", mediaId.toString(), "natural-end"))
            .post(body.toString().toRequestBody(JSON)))

    private fun api(vararg segments: String): HttpUrl =
        base.newBuilder().addPathSegment("api").apply { segments.forEach { addPathSegment(it) } }.build()

    private suspend fun data(request: Request.Builder, http: OkHttpClient = client): JSONObject =
        call(request, http) ?: throw NexusNetworkError(IOException("origin answered without data"))

    /** The envelope's `data`, or null for an empty 2xx; any other status throws [NexusOriginError]. */
    private suspend fun call(request: Request.Builder, http: OkHttpClient = client): JSONObject? {
        val response = execute(request, http)
        try {
            if (response.status !in 200..299) {
                val error = try {
                    JSONObject(response.body).getJSONObject("error")
                } catch (_: JSONException) {
                    // justify-ignore-error: a body that is not the error envelope
                    // (a proxy page) still carries its status.
                    null
                }
                val code = error?.optString("code")?.ifEmpty { null }
                throw NexusOriginError(response.status, code, error?.optJSONObject("details"))
            }
            return if (response.body.isEmpty()) null else JSONObject(response.body).getJSONObject("data")
        } catch (error: JSONException) {
            throw NexusNetworkError(IOException("origin answered a malformed body", error))
        }
    }

    private suspend fun execute(
        requestBuilder: Request.Builder,
        http: OkHttpClient,
        current: (() -> Boolean)? = null,
        unlimited: Boolean = false,
        sendCookies: Boolean = true,
        capturedCookie: String? = null,
        destination: OutputStream? = null,
        destinationLimit: Long = MAX_ORIGIN_RESPONSE_BYTES,
        validateBody: ((Response) -> Unit)? = null,
    ): NexusOriginResponse = suspendCancellableCoroutine { continuation ->
        if (requestBuilder.build().header("X-Nexus-Account") == null) DeviceSession.current()?.accountId()?.let { requestBuilder.header("X-Nexus-Account", it.toString()) }
        if (current == null && sendCookies && DeviceSession.current()?.remotelyAdmitted() != true) {
            val error = when (DeviceSession.current()?.remoteAdmission) {
                "SignInRequired" -> NexusOriginError(401, "E_UNAUTHENTICATED")
                "UpdateRequired" -> NexusOriginError(426, "E_WIRE_MISMATCH")
                else -> NexusNetworkError(IOException("remote credentials are not currently admitted"))
            }
            continuation.resumeWithException(error)
            return@suspendCancellableCoroutine
        }
        val cookie = capturedCookie ?: if (sendCookies) cookies.cookiesFor(origin) else null
        val request = requestBuilder
            .header("Origin", origin)
            .header("User-Agent", NexusWebView.USER_AGENT_TOKEN)
            .header("Accept", "application/json")
            .header("X-Nexus-Wire", BuildConfig.NEXUS_WIRE.toString())
            .header("Cache-Control", "no-store")
            .apply {
                if (!cookie.isNullOrBlank()) {
                    header("Cookie", cookie)
                }
            }
            .build()
        val call = http.newCall(request)
        continuation.invokeOnCancellation { call.cancel() }
        call.enqueue(
            object : Callback {
                override fun onFailure(call: Call, error: IOException) {
                    if (continuation.isActive) {
                        continuation.resumeWithException(NexusNetworkError(error))
                    }
                }

                override fun onResponse(call: Call, response: Response) {
                    CoroutineScope(Dispatchers.IO).launch {
                        try {
                            val result = response.use { if (it.isSuccessful) validateBody?.invoke(it); decodeResponse(it, current, unlimited, destination, destinationLimit) }
                            if (continuation.isActive) {
                                continuation.resume(result)
                            }
                        } catch (error: Throwable) {
                            if (continuation.isActive) {
                                continuation.resumeWithException(error)
                            }
                        }
                    }
                }
            }
        )
    }

    private suspend fun decodeResponse(response: Response, current: (() -> Boolean)?, unlimited: Boolean, destination: OutputStream?, destinationLimit: Long): NexusOriginResponse {
        val setCookies = if (current != null) response.headers("Set-Cookie") else emptyList()
        for (setCookie in setCookies) {
            if (current?.invoke() != true) throw NexusNetworkError(IOException("retired credential operation"))
            try { cookies.install(origin, setCookie, current) }
            catch (error: IOException) { throw NexusNetworkError(error) }
        }
        if (setCookies.isNotEmpty()) {
            cookies.flush()
        }
        if (destination != null && response.isSuccessful) {
            val body = response.body ?: throw NexusNetworkError(IOException("origin answered without content"))
            val limitCode = if (destinationLimit == MAX_CATALOG_BYTES) "E_CATALOG_TOO_LARGE" else "E_EPISODE_TRANSCRIPT_TOO_LARGE"
            if (body.contentLength() > destinationLimit) throw LocalStateError(limitCode, "saved content exceeds this device’s size limit")
            body.byteStream().use { input ->
                val buffer = ByteArray(64 * 1024)
                var bytes = 0L
                while (true) {
                    val count = try { input.read(buffer) } catch (error: IOException) { throw NexusNetworkError(error) }
                    if (count == -1) break
                    bytes += count
                    if (bytes > destinationLimit) throw LocalStateError(limitCode, "saved content exceeds this device’s size limit")
                    destination.write(buffer, 0, count)
                }
                if (body.contentLength() >= 0 && bytes != body.contentLength()) throw NexusNetworkError(IOException("origin content length mismatch"))
            }
            return NexusOriginResponse(response.code, "")
        }
        val body = response.body?.let {
            val declared = it.contentLength()
            if (!unlimited && declared > MAX_ORIGIN_RESPONSE_BYTES) {
                throw IOException("owned-origin response exceeds size limit")
            }
            if (unlimited) return@let try { it.string() } catch (error: IOException) { throw NexusNetworkError(error) }
            val source = it.source()
            val buffer = Buffer()
            while (true) {
                val read = try { source.read(buffer, MAX_ORIGIN_RESPONSE_BYTES + 1 - buffer.size) } catch (error: IOException) { throw NexusNetworkError(error) }
                if (read == -1L) {
                    break
                }
                if (buffer.size > MAX_ORIGIN_RESPONSE_BYTES) {
                    throw IOException("owned-origin response exceeds size limit")
                }
            }
            buffer.readUtf8()
        }.orEmpty()
        if (current == null && (response.code == 401 || response.code == 426)) DeviceSession.current()?.requestCheck()
        return NexusOriginResponse(response.code, body)
    }

    private companion object {
        val JSON = "application/json; charset=utf-8".toMediaType()
    }
}
