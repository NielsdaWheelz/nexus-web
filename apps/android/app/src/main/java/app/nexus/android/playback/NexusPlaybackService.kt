package app.nexus.android.playback

import android.content.Intent
import android.os.Bundle
import android.os.SystemClock
import androidx.annotation.OptIn
import androidx.core.content.edit
import androidx.core.net.toUri
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.Player.PositionInfo
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSession.ConnectionResult
import androidx.media3.session.MediaSessionService
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionError
import androidx.media3.session.SessionResult
import app.nexus.android.DeviceSession
import app.nexus.android.NexusOriginClient
import app.nexus.android.NexusOriginError
import app.nexus.android.LocalStateError
import app.nexus.android.R
import app.nexus.android.offline.OfflineStore
import app.nexus.android.offline.EpisodeLease
import app.nexus.android.resume.LoadedPlace
import app.nexus.android.resume.ResumeDecision
import app.nexus.android.resume.ResumeIntent
import app.nexus.android.resume.chooseResume
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.SettableFuture
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.OkHttpClient
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.UUID

// only the time-saved counter is a device preference; podcast absence means silence skipping off.
private const val PREFS = "nexus.player"
private const val PAUSES_SAVED_MS = "pause-shortening.saved-on-device-ms"

/**
 * The device's one audio engine on android: ExoPlayer behind a media session
 * (notification, lock screen, media buttons), driven by the web over
 * `window.nexusPlayer` (PlayerBridge → ACTION_REQUEST), recording through
 * [ListeningRecorder] and pushing a snapshot (ACTION_EVENT) on every change and
 * each second while playing. A downloaded episode plays from its offline file
 * under an [OfflineStore] lease held while it is loaded. Every play, from the
 * web or a controller, goes through [resume].
 */
@OptIn(UnstableApi::class)
class NexusPlaybackService : MediaSessionService(), Player.Listener {
    companion object {
        const val ACTION_REQUEST = "app.nexus.Player.Request"
        const val ACTION_EVENT = "app.nexus.Player.Event"
        const val ARG_JSON = "json"
        private var nextSnapshotId = 0L
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val loads = Mutex()
    private val descriptorReads = Semaphore(4)
    private lateinit var player: ExoPlayer
    private lateinit var session: MediaSession
    private val controllerListeners = mutableSetOf<Player.Listener>()
    private var publishedCommands: Player.Commands? = null
    private lateinit var recorder: ListeningRecorder
    private lateinit var offline: OfflineStore
    private lateinit var origin: NexusOriginClient
    private val prefs by lazy { getSharedPreferences(PREFS, MODE_PRIVATE) }
    private val device by lazy { DeviceSession.get(this) }
    private var releaseDevice: (() -> Unit)? = null
    private var releaseStop: (() -> Unit)? = null
    private var account: UUID? = null
    private var accountLifetime: Long = -1
    private data class LoadedIntent(
        val generation: Long, val loadId: String, val entry: String?, val key: String, val owner: UUID, val lifetime: Long,
    )
    private var pendingRecent: LoadedIntent? = null
    private var store: PlaybackStore? = null
    private val undoQueue: JSONObject? get() = store?.value?.optJSONObject("previous_queue")
    private var pendingCheckpoint: Pair<PlaybackStore, JSONObject>? = null
    private var documentOwner: MediaSession.ControllerInfo? = null
    private var documentId: String? = null
    private var draft: QueueDraft? = null
    private var offlineUnsubscribe: (() -> Unit)? = null
    private var activationGeneration = 0L
    private var activationStartedAt = 0L
    private data class EndTransition(val queueId: String, val revision: Long, val entryId: String, val loadId: String?)
    private var pendingEnd: EndTransition? = null
    private var source: JSONObject? = null // {descriptor, package_id, local_content_repair}
    private var loadedEntryId: String? = null
    private var loadId: String? = null // a fresh occurrence, including same-media reloads and service restarts
    private var installingSource = false // suppress reentrant listener snapshots, including same-media installs
    private var leased: EpisodeLease? = null
    /**
     * A paused seek reached the end, and no seek, play or install has moved it since. It is an
     * ordinary seek, not a natural end, and the next play replays from the start. Media3 cannot
     * report it: STATE_ENDED needs the clock to pass the duration and media3 clamps a seek 1 µs
     * short of it. Position cannot stand in, because an estimated duration can fall short of the
     * audio, and a pause in that tail is no rest.
     */
    private var restsAtEnd = false
    private var heardFrom: Long? = null
    private var explicitStartMs: Int? = null
    private data class RestoreIntent(val mediaId: UUID, val entryId: String, val lifetime: Long, val generation: Long)
    private var restoringStream: RestoreIntent? = null
    private var loadedRevision: String? = null
    private data class Activation(val descriptor: JSONObject, val lease: EpisodeLease?, val localRepair: LocalStateError? = null)
    private data class RemoteActivation(
        val mediaId: UUID,
        val accountId: UUID,
        val lifetime: Long,
        val generation: Long,
        val gestureEpoch: Int?,
        val response: JSONObject?,
        val refused: Boolean,
        val localRepair: LocalStateError?,
    )
    private var savingFailed = false
    private var sessionShortenPauses: Boolean? = null
    private var error: String? = null
    private var playbackFailed = false
    private var synced = true
    private var consumptionRevision = 0L
    private var installingPosition = false
    private var ticker: Job? = null
    private var savedMs = 0L
    private var savedFrom: Pair<Long, Long>? = null // (elapsed, position) where the current shortened stretch began

    override fun onCreate() {
        super.onCreate()
        offline = OfflineStore.get(this)
        origin = NexusOriginClient()
        savedMs = prefs.getLong(PAUSES_SAVED_MS, 0)
        val http = OkHttpDataSource.Factory(OkHttpClient()).setUserAgent("NexusAndroid/1")
        val files = DefaultDataSource.Factory(this, http) // file:// for a downloaded episode, else http(s)
        player = ExoPlayer.Builder(this)
            .setMediaSourceFactory(DefaultMediaSourceFactory(files))
            .setAudioAttributes(
                AudioAttributes.Builder().setContentType(C.AUDIO_CONTENT_TYPE_SPEECH).setUsage(C.USAGE_MEDIA).build(),
                true,
            )
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_LOCAL)
            .setSeekBackIncrementMs(15_000)
            .setSeekForwardIncrementMs(30_000)
            .build()
        // the notification, lock screen and media buttons play through resume(), like the web
        val controlled = object : ForwardingPlayer(player) {
            override fun addListener(listener: Player.Listener) { controllerListeners.add(listener); super.addListener(listener) }
            override fun removeListener(listener: Player.Listener) { controllerListeners.remove(listener); super.removeListener(listener) }
            override fun getAvailableCommands(): Player.Commands {
                val commands = super.getAvailableCommands().buildUpon()
                    .remove(Player.COMMAND_SEEK_TO_NEXT).remove(Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
                    .remove(Player.COMMAND_SEEK_TO_PREVIOUS).remove(Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
                if (hasNextMediaItem()) commands.add(Player.COMMAND_SEEK_TO_NEXT).add(Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
                if (hasPreviousMediaItem()) commands.add(Player.COMMAND_SEEK_TO_PREVIOUS).add(Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
                return commands.build()
            }
            override fun isCommandAvailable(command: Int): Boolean = availableCommands.contains(command)
            override fun play() {
                val key = key()
                val loaded = loadId
                val mine = retireActivation()
                scope.launch {
                    val prepared = prepareResume()
                    loads.withLock {
                        if (mine != activationGeneration || key != key() || loaded != loadId) return@withLock
                        if (key == null) {
                            if (activateCurrent(play = true, checkpoint = true, prepared = prepared)) recordRecentPlayback()
                        } else if (resume(key, loaded, mine, prepared) == null) recordRecentPlayback()
                    }
                }
            }
            override fun prepare() {
                val loaded = loadId
                val mine = retireActivation()
                scope.launch { loads.withLock {
                    if (mine == activationGeneration && loadId == loaded) preparePlayback()
                } }
            }
            override fun stop() = transport("stop")
            override fun seekToNextMediaItem() = transport("next")
            override fun seekToNext() = transport("next")
            override fun seekToPreviousMediaItem() = transport("previous")
            override fun seekToPrevious() = transport("previous")
            override fun hasNextMediaItem(): Boolean = store?.header()?.let {
                !it.isNull("current_index") && it.getInt("current_index") + 1 < it.getInt("count")
            } == true
            override fun hasPreviousMediaItem(): Boolean = store?.header()?.getInt("count")?.let { it > 0 } == true

            override fun pause() {
                val mine = retireActivation()
                scope.launch { loads.withLock {
                    if (mine == activationGeneration) { player.pause(); saveCheckpoint() }
                } }
            }
            override fun seekTo(positionMs: Long) = seekFromController(positionMs)
            override fun seekTo(mediaItemIndex: Int, positionMs: Long) {
                if (mediaItemIndex == currentMediaItemIndex) seekFromController(positionMs)
            }
            override fun seekBack() = seekFromController(currentPosition - seekBackIncrement)
            override fun seekForward() = seekFromController(currentPosition + seekForwardIncrement)
            // Media3 rewinds an ended item before play; resume owns replay authority.
            override fun seekToDefaultPosition() {
                if (playbackState != Player.STATE_ENDED) seekFromController(0)
            }
            override fun seekToDefaultPosition(mediaItemIndex: Int) {
                if (mediaItemIndex == currentMediaItemIndex) seekToDefaultPosition()
            }
        }
        session = MediaSession.Builder(this, controlled).setCallback(Callback()).build()
        player.addListener(this)
        recorder = ListeningRecorder(
            context = this,
            scope = scope,
            origin = origin,
            outbox = ActivityOutbox(File(filesDir, "player/spans.json")),
            sample = {
                val duration = player.duration.takeIf { it != C.TIME_UNSET && it > 0 }
                ListeningRecorder.Sample(
                    maxOf(0, player.currentPosition),
                    duration ?: leased?.audioDurationMs,
                )
            },
            onAdopt = ::installPosition,
            onSaveFailed = ::listeningSaveFailed,
            onAccepted = { consumptionRevision += 1; publish() },
            onConnected = { refreshLoadedPlace(checkAdmission = true) },
            onSynced = {
                synced = it
                publish()
            },
            onRefused = { mediaId ->
                if (key() == mediaId.toString()) {
                    recorder.fence()
                    player.pause()
                    error = "original no longer available · listening saved locally"
                    playbackFailed = true
                }
                synced = false
                publish()
            },
            onTerminal = { saveLane ->
                val playback = store ?: throw IOException("playback account is unbound")
                val endedEntry = loadedEntryId?.takeIf { playback.queue.nullableString("current_entry_id") == it }
                playback.update { envelope ->
                    saveLane(envelope)
                    val queue = envelope.getJSONObject("queue")
                    val index = (0 until queue.getJSONArray("entries").length())
                        .firstOrNull { queue.getJSONArray("entries").getJSONObject(it).getString("id") == endedEntry }
                    if (index != null && index + 1 < queue.getJSONArray("entries").length()) {
                        moveCursor(queue, 1)
                        queue.put("revision", queue.getLong("revision") + 1)
                        envelope.put("checkpoint", JSONObject.NULL).put("previous_queue", JSONObject.NULL)
                    }
                }
                endedEntry?.takeUnless { playback.queue.nullableString("current_entry_id") == it }?.let { entry ->
                    pendingEnd = EndTransition(playback.queue.getString("queue_id"), playback.queue.getLong("revision"), entry, loadId)
                }
            },
        )
        offlineUnsubscribe = offline.addListener { scope.launch {
            if (leased?.isAuthorized() == false) {
                retireActivation()
                loads.withLock {
                    if (leased?.isAuthorized() == false) {
                        player.pause()
                        recorder.stop()
                        drop()
                    }
                }
            } else publish()
        } }
        releaseStop = device.ownPlaybackStop {
            retireActivation()
            loads.withLock {
                try { unbind() }
                finally {
                    // Explicit sign-out discards pending progress after attempting its checkpoint.
                    recorder.retire()
                    pendingCheckpoint = null
                }
            }
        }
        releaseDevice = device.subscribe { scope.launch { adoptDeviceAccount() } }
        scope.launch { adoptDeviceAccount(); device.checkSession() }
    }

    /** Only DeviceSession chooses the namespace; document hellos merely subscribe. */
    private suspend fun adoptDeviceAccount() {
        try { device.initialize() } catch (_: IOException) { return }
        try {
            val restore = loads.withLock {
                val owner = device.accountId()
                val lifetime = device.recentLifetime()
                if (owner != account || lifetime != accountLifetime) {
                    unbind()
                    if (owner != null && owner == device.accountId() && lifetime == device.recentLifetime()) {
                        val playback = PlaybackStore.open(this, owner)
                        store = playback
                        playback.onListeningChanged = { scope.launch { publish() } }
                        account = owner
                        accountLifetime = lifetime
                        recorder.bind(owner, playback)
                        consumptionRevision = 0
                        // A restored queue never starts audio or manufactures a sample.
                        restoreDownload()
                    }
                    publish()
                }
                if (owner != null && device.remotelyAdmitted()) store?.let { recorder.bind(owner, it) }
                val entry = store?.header()?.optJSONObject("current_entry")
                if (entry == null || source != null || playbackFailed || !device.remotelyAdmitted()) null
                else {
                    val target = RestoreIntent(UUID.fromString(entry.getString("media_id")), entry.getString("id"), lifetime, activationGeneration)
                    target.takeUnless { it == restoringStream }?.also { restoringStream = it }
                }
            }
            if (restore != null) {
                try {
                    val prepared = prepareActivation(restore.mediaId)
                    loads.withLock {
                        if (restore.generation == activationGeneration && accountLifetime == restore.lifetime &&
                            accountLifetime == device.recentLifetime() && restore.entryId == store?.queue?.nullableString("current_entry_id") &&
                            source == null) activateCurrent(play = false, checkpoint = true,
                            prepared = prepared?.copy(gestureEpoch = null))
                    }
                } finally {
                    if (restoringStream == restore) restoringStream = null
                }
            }
        } catch (_: IOException) {
            error = "saved playback couldn’t be opened"
            publish()
        } catch (_: JSONException) {
            error = "saved playback couldn’t be opened"
            publish()
        } catch (_: IllegalArgumentException) {
            error = "saved playback couldn’t be opened"
            publish()
        }
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession = session

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val result = super.onStartCommand(intent, flags, startId)
        if (intent == null) {
            // a sticky restart after process death has nothing to play
            stopSelf(startId)
            return START_NOT_STICKY
        }
        return result
    }

    override fun onDestroy() {
        device.setPlaybackActive(false)
        releaseDevice?.invoke()
        releaseStop?.invoke()
        player.pause()
        saveCheckpoint()
        accrueSaved()
        prefs.edit { putLong(PAUSES_SAVED_MS, savedMs) }
        player.removeListener(this)
        offlineUnsubscribe?.invoke()
        store?.onListeningChanged = null
        recorder.close()
        release()
        scope.cancel()
        session.release()
        player.release()
        super.onDestroy()
    }

    private inner class Callback : MediaSession.Callback {
        /** Any controller: queue transport, play/pause and the 15/30 s seeks; the bridge also gets our two actions. */
        override fun onConnect(session: MediaSession, controller: MediaSession.ControllerInfo): ConnectionResult {
            val commands = ConnectionResult.DEFAULT_SESSION_COMMANDS.buildUpon()
            if (isBridge(controller)) {
                commands.add(SessionCommand(ACTION_REQUEST, Bundle.EMPTY))
                commands.add(SessionCommand(ACTION_EVENT, Bundle.EMPTY))
            }
            val player = Player.Commands.Builder().addAll(
                Player.COMMAND_PLAY_PAUSE, Player.COMMAND_PREPARE, Player.COMMAND_STOP,
                Player.COMMAND_SEEK_TO_DEFAULT_POSITION, Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM,
                Player.COMMAND_SEEK_BACK, Player.COMMAND_SEEK_FORWARD,
                Player.COMMAND_SEEK_TO_NEXT, Player.COMMAND_SEEK_TO_PREVIOUS,
                Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM, Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM,
                Player.COMMAND_GET_CURRENT_MEDIA_ITEM, Player.COMMAND_GET_TIMELINE, Player.COMMAND_GET_METADATA,
                Player.COMMAND_GET_AUDIO_ATTRIBUTES, Player.COMMAND_GET_DEVICE_VOLUME, Player.COMMAND_GET_TRACKS,
            )
            return ConnectionResult.AcceptedResultBuilder(session)
                .setAvailableSessionCommands(commands.build())
                .setAvailablePlayerCommands(player.build())
                .build()
        }

        override fun onDisconnected(session: MediaSession, controller: MediaSession.ControllerInfo) {
            if (documentOwner == controller) { draft = null; documentOwner = null; documentId = null }
        }

        override fun onCustomCommand(
            session: MediaSession,
            controller: MediaSession.ControllerInfo,
            customCommand: SessionCommand,
            args: Bundle,
        ): ListenableFuture<SessionResult> {
            val raw = args.getString(ARG_JSON)
            if (!isBridge(controller) || customCommand.customAction != ACTION_REQUEST || raw == null) {
                return Futures.immediateFuture(SessionResult(SessionError.ERROR_NOT_SUPPORTED))
            }
            val result = SettableFuture.create<SessionResult>()
            val inbound = try { JSONObject(raw) } catch (_: JSONException) { null } // justify-ignore-error: malformed input is answered below.
            val op = inbound?.optString("op")
            val ownsDocument = inbound != null && inbound.optString("document_id") == documentId && controller == documentOwner
            val admissionError = try {
                when {
                    !ownsDocument -> null
                    op == "queue_command" -> queueCommandRefusal(checkNotNull(inbound))
                    op in setOf("play", "seek", "seekAndPlay") -> loadedCommandRefusal(checkNotNull(inbound))
                    else -> null
                }
            } catch (_: JSONException) {
                // justify-ignore-error: malformed commands are refused before activation retirement.
                "Invalid"
            } catch (_: IllegalArgumentException) {
                // justify-ignore-error: malformed commands are refused before activation retirement.
                "Invalid"
            }
            if (admissionError != null) {
                result.set(SessionResult(SessionResult.RESULT_SUCCESS, Bundle().apply {
                    putString(ARG_JSON, failure(admissionError).toString())
                }))
                return result
            }
            val mine = if (
                (ownsDocument && (
                    (op == "queue_read" && inbound.optBoolean("reconcile")) ||
                    op in setOf("cancelPlayback", "play", "pause", "seekAndPlay", "seek", "fence", "unbind", "dismiss", "queue_commit") ||
                    (op == "queue_command" && inbound.optJSONObject("command")?.optString("kind") in setOf("select", "next", "previous", "stop"))
                ))
            ) retireActivation()
            else if (ownsDocument && op == "queue_command" && inbound.optJSONObject("command")?.optString("kind") == "restore") activationGeneration
            else null
            scope.launch {
                val reply = try {
                    handle(JSONObject(raw), controller, mine)
                } catch (_: JSONException) {
                    // justify-ignore-error: a missing or ill-typed arg is answered, not acted on.
                    failure("Invalid")
                } catch (_: IllegalArgumentException) {
                    // justify-ignore-error: as above, for an id that is not a uuid.
                    failure("Invalid")
                } catch (localError: LocalStateError) {
                    error = "downloaded content needs repair · open downloads to review"
                    publish()
                    failure(localError.code)
                } catch (_: IOException) {
                    // justify-ignore-error: an unsaved queue is refused, preserving its durable predecessor.
                    player.pause()
                    error = "couldn’t confirm queue change"
                    publish()
                    failure("Unavailable")
                }
                val boundedReply = if (reply.toString().toByteArray(Charsets.UTF_8).size > 32 * 1024)
                    failure("Limit") else reply
                val extras = Bundle().apply { putString(ARG_JSON, boundedReply.toString()) }
                result.set(SessionResult(SessionResult.RESULT_SUCCESS, extras))
            }
            return result
        }
    }

    private data class QueueDraft(val begin: JSONObject, val entries: Array<JSONObject?>,
        val controller: MediaSession.ControllerInfo, val document: String)

    // ---- ops ----

    private suspend fun handle(request: JSONObject, controller: MediaSession.ControllerInfo, mine: Long?): JSONObject {
        val op = request.getString("op")
        val document = request.getString("document_id")
        if (op.startsWith("queue_") && request.toString().toByteArray(Charsets.UTF_8).size > PlaybackStore.MESSAGE_BYTES)
            return failure("Limit")
        if (op == "document_detach") return loads.withLock {
            if (documentOwner == controller && documentId == document) {
                draft = null
                documentOwner = null
                documentId = null
            }
            ok()
        }
        if (op == "hello") {
            adoptDeviceAccount()
            return loads.withLock {
                if (documentOwner != controller || documentId != document) {
                    draft = null
                }
                documentOwner = controller
                documentId = document
                publish()
                if (account == null) failure("NotConnected") else ok()
            }
        }
        if (documentOwner != controller || documentId != document) return failure("NotConnected")
        if (op == "unbind") return loads.withLock {
            if (mine != activationGeneration) return failure("Stale")
            unbind(); ok()
        }
        if (account == null) return failure("NotConnected")
        if (op == "observe_consumption") return loads.withLock {
            require(request.keys().asSequence().toSet() == setOf("id", "op", "document_id", "account_id", "observations"))
            if (request.getString("account_id") != account.toString()) return failure("AccountMismatch")
            val observations = request.getJSONArray("observations")
            if (observations.length() > 100 || request.toString().toByteArray(Charsets.UTF_8).size > 32 * 1024) return failure("Limit")
            recorder.observe((0 until observations.length()).map(observations::getJSONObject))
            store?.collect(device.catalog.consumptionRevision())
            ok()
        }
        if (op == "retry_listening") return loads.withLock {
            require(request.keys().asSequence().toSet() == setOf("id", "op", "document_id", "media_id"))
            recorder.retry(UUID.fromString(request.getString("media_id"))); ok()
        }
        if (op == "queue_command") queueCommandRefusal(request)?.let { return failure(it) }
        val prepared = prepareRequest(request)
        if (op.startsWith("queue_")) return loads.withLock {
            if (mine != null && mine != activationGeneration) return failure("Stale")
            queueRequest(request, controller, document, prepared)
        }
        when (op) {
            "cancelPlayback" -> return loads.withLock {
                if (mine != activationGeneration) failure("Stale") else ok()
            }
            "dismiss" -> loads.withLock {
                if (mine != activationGeneration) return failure("Stale")
                player.pause()
                if (!recorder.stop()) throw IOException("listening checkpoint was not persisted")
                if (mine != activationGeneration) return failure("Stale")
                drop()
            }
            else -> loads.withLock {
                if (mine != null && mine != activationGeneration) return failure("Stale")
                // Validate the occurrence at application, after any source replacement finished.
                if (request.getString("key") != key() || request.getString("expected_load_id") != loadId)
                    return failure("Stale")
                if (op in setOf("play", "seek", "seekAndPlay")) loadedCommandRefusal(request)?.let { return failure(it) }
                when (op) {
                    "chapters" -> {
                        val offset = request.getInt("offset")
                        val limit = request.getInt("limit")
                        require(offset >= 0 && limit in 1..20)
                        val chapters = descriptor()?.optJSONArray("chapters") ?: JSONArray()
                        val page = JSONArray()
                        for (index in offset until minOf(offset + limit, chapters.length())) page.put(chapters.get(index))
                        return JSONObject().put("ok", true).put("chapters", page).put("chapter_count", chapters.length())
                    }
                    "rate" -> {
                        val rate = request.getDouble("value")
                        player.setPlaybackSpeed(rate.toFloat())
                        recorder.pinRate(rate)
                        checkpoint()
                    }
                    "sessionShortenPauses" -> {
                        sessionShortenPauses = request.getBoolean("on")
                        applyShortenPauses()
                        checkpoint()
                    }
                    "seekAndPlay" -> {
                        if (loadedEntryId != store?.queue?.nullableString("current_entry_id")) return failure("Stale")
                        if (recorder.fenced() || playbackFailed) return failure("Fenced")
                        seek(request.coordinate("position_ms").toLong())
                        if (!atEnd()) {
                            preparePlayback()
                            player.play()
                            recordRecentPlayback()
                        }
                        checkpoint()
                    }
                    "seek" -> if (!recorder.fenced()) {
                        seek(request.coordinate("position_ms").toLong())
                        checkpoint()
                    }
                    "play" -> {
                        resume(request.getString("key"), request.getString("expected_load_id"), mine ?: return failure("Stale"), prepared)?.let { return failure(it) }
                        recordRecentPlayback()
                    }
                    "pause" -> {
                        player.pause()
                        checkpoint()
                    }
                    "fence" -> {
                        player.pause()
                        checkpoint()
                        if (!recorder.fence()) return failure("Unavailable")
                    }
                    "reconcile" -> if (!reconcile(prepared)) return failure("Unavailable")
                    else -> return failure("Invalid")
                }
                publish()
            }
        }
        return ok()
    }

    private fun loadedCommandRefusal(request: JSONObject): String? {
        val epoch = request.coordinate("expected_reset_epoch")
        if (request.getString("op") != "play") request.coordinate("position_ms")
        return if (request.getString("key") == key() && request.getString("expected_load_id") == loadId &&
            epoch == descriptor()?.coordinate("reset_epoch")) null else "Stale"
    }

    /** OS seeks use the same intent and loaded occurrence fences as document commands. */
    private fun seekFromController(positionMs: Long) {
        val loaded = loadId
        val mine = retireActivation()
        scope.launch { loads.withLock {
            if (mine != activationGeneration || loadId != loaded || recorder.fenced()) return@withLock
            seek(positionMs)
            saveCheckpoint()
        } }
    }

    private fun seek(positionMs: Long) {
        val mediaId = key()?.let(UUID::fromString) ?: return
        val playback = store ?: return
        val intent = ResumeIntent.Explicit(positionMs.coerceIn(0L, Int.MAX_VALUE.toLong()).toInt())
        val decision = chooseResume(playback.resumeFacts(mediaId, null, decodedDuration(), knownEpoch(mediaId)), intent)
        if (decision !is ResumeDecision.Position) return
        restoreEndedSelection()
        heardFrom = null
        val duration = decodedDuration()
        restsAtEnd = duration != null && decision.positionMs >= duration
        if (restsAtEnd) player.pause()
        if (duration == null) {
            explicitStartMs = decision.positionMs
            installingPosition = true
            try { player.seekTo(decision.positionMs.toLong()) }
            finally { installingPosition = false }
        } else player.seekTo(decision.positionMs.toLong())
    }

    private fun decodedDuration(): Int? =
        (player.duration.takeIf { it != C.TIME_UNSET && it > 0 } ?: leased?.audioDurationMs)?.let(Math::toIntExact)

    /** Called under [loads]; only a fully installed source may publish its occurrence. */
    private suspend fun install(
        activation: Activation,
        entryId: String,
        intent: ResumeIntent,
        epoch: Int?,
        play: Boolean,
    ): Boolean {
        val (descriptor, lease, localRepair) = activation
        val mediaId = UUID.fromString(descriptor.getString("media_id"))
        val generation = activationGeneration
        installingSource = true
        var installedLease = false
        try {
            val playback = store ?: return false
            val observation = playback.observation(mediaId) ?: return false
            val state = observation.getJSONObject("state")
            val duration = lease?.audioDurationMs?.let(Math::toIntExact)
            val decision = chooseResume(playback.resumeFacts(mediaId, null, duration, epoch), intent)
            if (decision !is ResumeDecision.Position) return false
            val position = decision.positionMs
            player.stop()
            if (!recorder.stop()) throw IOException("listening checkpoint was not persisted")
            if (generation != activationGeneration || account != device.accountId() || accountLifetime != device.recentLifetime()) return false
            descriptor.put("position_ms", position)
                .put("reset_epoch", state.get("reset_epoch"))
                .put("consumption_override_revision", state.get("consumption_override_revision"))
            release()
            val nextSource = JSONObject().put("descriptor", descriptor)
                .put("package_id", lease?.packageId?.toString() ?: JSONObject.NULL)
                .put("local_content_repair", localRepair != null)
            sessionShortenPauses = null
            error = localRepair?.let { "downloaded content needs repair · streaming current version" }
            playbackFailed = false
            val file = lease?.audioFile
            leased = lease
            installedLease = true
            val metadata = MediaMetadata.Builder()
                .setTitle(descriptor.getString("title"))
                .setArtist(descriptor.nullableString("subtitle"))
                .setArtworkUri(if (lease != null) lease.artworkFile?.toUri() else descriptor.nullableString("artwork_url")?.toUri())
                .build()
            val uri = file?.toUri() ?: descriptor.getString("stream_url").toUri()
            player.setMediaItem(
                MediaItem.Builder().setUri(uri).setMediaId(mediaId.toString()).setMediaMetadata(metadata).build(),
                position.toLong(),
            )
            player.setPlaybackSpeed(descriptor.getDouble("playback_rate").toFloat())
            player.skipSilenceEnabled = descriptor.nullableString("pause_shortening_mode") == "Natural"
            // Listener snapshots can only expose the new source once its settings are installed.
            source = nextSource
            loadId = UUID.randomUUID().toString()
            loadedEntryId = entryId
            loadedRevision = observation.getString("consumption_revision")
            pendingEnd = null
            restsAtEnd = duration != null && position >= duration
            explicitStartMs = position.takeIf { intent is ResumeIntent.Explicit }
            heardFrom = null
            recorder.start(mediaId, descriptor.getLong("reset_epoch"), descriptor.nullableLong("consumption_override_revision"))
            player.prepare()
            if (play && !restsAtEnd) player.play()
            return true
        } finally {
            if (!installedLease) lease?.close()
            installingSource = false
            publish()
        }
    }

    /** A loaded occurrence may continue through a slow read. That read still owns access and epoch. */
    private suspend fun prepareResume(): RemoteActivation? {
        val mediaId = resumeMediaId() ?: return null
        if (recorder.fenced() && key() == mediaId.toString()) return prepareActivation(mediaId, preferDownload = false)
        if (key() != mediaId.toString() || !recorder.attached() || playbackFailed) {
            return prepareActivation(mediaId)
        }
        if (player.playWhenReady) return null
        val intent = loadedIntent() ?: return null
        val read = scope.async { prepareActivation(mediaId, preferDownload = false) }
        val budget = (activationStartedAt + 200 - SystemClock.elapsedRealtime()).coerceAtLeast(0L)
        if (leased == null && !recorder.pending()) {
            val received = withTimeoutOrNull(budget) { read.await() }
            if (received != null) return received
        }
        if (read.isCompleted) return read.await()
        observeLater(intent, read)
        return null
    }

    private fun refreshLoadedPlace(checkAdmission: Boolean = false) {
        val intent = loadedIntent() ?: return
        val read = scope.async {
            if (checkAdmission && !device.remotelyAdmitted()) device.checkSession()
            if (!sameOccurrence(intent)) null else prepareActivation(UUID.fromString(intent.key), preferDownload = false)
        }
        observeLater(intent, read)
    }

    private fun observeLater(intent: LoadedIntent, read: Deferred<RemoteActivation?>) {
        scope.launch {
            val remote = read.await() ?: return@launch
            loads.withLock {
                if (!sameOccurrence(intent)) return@withLock
                if (!remote.refused && remote.response == null && intent.generation != activationGeneration) return@withLock
                try {
                    observeResume(remote)
                } catch (_: IOException) {
                    listeningSaveFailed()
                } catch (_: JSONException) {
                    error = "place-unavailable"
                    publish()
                } catch (_: IllegalArgumentException) {
                    error = "place-unavailable"
                    publish()
                }
            }
        }
    }

    private fun observeResume(remote: RemoteActivation): Boolean {
        if (remote.accountId != account || remote.lifetime != accountLifetime || key() != remote.mediaId.toString()) return false
        if (remote.refused) {
            recorder.fence()
            player.pause()
            playbackFailed = true
            error = "episode unavailable"
            publish()
            recorder.sourceRefused(remote.mediaId)
            return false
        }
        val observation = remote.response?.getJSONObject("observation")
        if (observation != null) {
            recorder.observe(listOf(observation))
            if (store?.record(remote.mediaId)?.optBoolean("source_unavailable") == true) recorder.retry(remote.mediaId)
            if (error == "place-unavailable") error = null
        } else if (device.remotelyAdmitted()) {
            error = "place-unavailable"
        }
        publish()
        return true
    }

    /** Called under loads; acknowledgement follows the installed/resumed occurrence. */
    private suspend fun resume(expectedKey: String?, expectedLoadId: String?, mine: Long, prepared: RemoteActivation?): String? {
        if (mine != activationGeneration || expectedKey == null || expectedKey != key() || expectedLoadId != loadId ||
            account != device.accountId() || accountLifetime != device.recentLifetime()) return "Stale"
        if (recorder.fenced() && !playbackFailed) return if (reconcile(prepared)) "Reconciled" else "Fenced"
        if (loadedEntryId != store?.queue?.nullableString("current_entry_id") || !recorder.attached() || playbackFailed) {
            val activated = activateCurrent(play = true, checkpoint = true, prepared = prepared)
            return if (mine != activationGeneration) "Stale" else if (activated) null else "Unavailable"
        }
        val mediaId = UUID.fromString(expectedKey)
        if (prepared != null && !observeResume(prepared)) return "AuthorityRefused"
        if (mine != activationGeneration) return "Reconciled"
        if (player.playWhenReady) return null
        val playback = store ?: return "Stale"
        val observation = playback.observation(mediaId)
        val revision = observation?.getString("consumption_revision")
        val previous = loadedRevision
        val epoch = descriptor()?.coordinate("reset_epoch") ?: return "Stale"
        val loaded = LoadedPlace(
            Math.toIntExact(player.currentPosition.coerceAtLeast(0)), epoch, atEnd(), recorder.pending(),
            revision != null && (previous == null || revision.toBigInteger() > previous.toBigInteger()),
        )
        val decision = chooseResume(playback.resumeFacts(mediaId, loaded, decodedDuration(), prepared?.gestureEpoch ?: epoch), ResumeIntent.Resume)
        when (decision) {
            is ResumeDecision.PauseAt -> { installPosition(observation ?: return "Stale"); return "Reconciled" }
            is ResumeDecision.Position -> {
                if (atEnd()) recorder.replayed()
                if (player.currentPosition != decision.positionMs.toLong() || atEnd()) moveWithoutSampling(decision.positionMs)
            }
            ResumeDecision.Keep -> Unit
        }
        loadedRevision = revision
        if (!restsAtEnd) {
            preparePlayback()
            player.play()
        }
        return null
    }

    /** Explicit writer reconciliation retires the fence. Passive observations only act on a higher epoch. */
    private suspend fun reconcile(prepared: RemoteActivation?): Boolean {
        val mediaId = key()?.let(UUID::fromString) ?: return true
        if (prepared != null && (prepared.mediaId != mediaId || prepared.accountId != account ||
                prepared.lifetime != accountLifetime || prepared.generation != activationGeneration)) return false
        if (!recorder.fence()) return false
        if (prepared?.refused == true) return observeResume(prepared)
        val observation = prepared?.response?.getJSONObject("observation")
        if (observation == null) {
            error = "place-unavailable"
            synced = false
            publish()
            return false
        }
        recorder.adopt(observation)
        error = null
        synced = !recorder.pending()
        publish()
        return true
    }

    private fun installPosition(observation: JSONObject) {
        if (observation.getString("media_id") != key()) return
        val playback = store ?: return
        val descriptor = descriptor() ?: return
        val epoch = descriptor.coordinate("reset_epoch")
        val state = observation.getJSONObject("state")
        val mediaId = UUID.fromString(observation.getString("media_id"))
        val loaded = LoadedPlace(Math.toIntExact(player.currentPosition.coerceAtLeast(0)), epoch, atEnd(), false, true)
        val decision = chooseResume(playback.resumeFacts(mediaId, loaded, decodedDuration(), null), ResumeIntent.ObserveAccount)
        if (decision !is ResumeDecision.PauseAt) return
        retireActivation()
        player.pause()
        moveWithoutSampling(decision.positionMs)
        descriptor.put("reset_epoch", state.get("reset_epoch"))
            .put("consumption_override_revision", state.get("consumption_override_revision"))
            .put("position_ms", decision.positionMs)
        loadedRevision = observation.getString("consumption_revision")
        saveCheckpoint()
        error = null
        synced = !recorder.pending()
        publish()
    }

    private fun moveWithoutSampling(position: Int) {
        installingPosition = true
        try {
            explicitStartMs = null
            heardFrom = null
            restsAtEnd = decodedDuration()?.let { position >= it } == true
            player.seekTo(position.toLong())
        } finally {
            installingPosition = false
        }
    }

    /** Ended, or resting at the end. */
    private fun atEnd(): Boolean = player.playbackState == Player.STATE_ENDED || restsAtEnd

    /** Preparing after stop/error reloads the media, including through a media-session controller. */
    private fun preparePlayback() {
        if (player.playbackState == Player.STATE_IDLE && source != null) loadId = UUID.randomUUID().toString()
        player.prepare()
        publish()
    }

    private fun drop(keepError: Boolean = false) {
        release()
        player.stop()
        player.clearMediaItems()
        source = null
        loadId = null
        loadedEntryId = null
        pendingEnd = null
        loadedRevision = null
        explicitStartMs = null
        heardFrom = null
        sessionShortenPauses = null
        if (!keepError) { error = null; playbackFailed = false }
        applyShortenPauses()
        publish()
    }

    private fun release() {
        leased?.close()
        leased = null
    }

    private fun descriptor(): JSONObject? = source?.getJSONObject("descriptor")

    private fun key(): String? = descriptor()?.getString("media_id")

    private suspend fun queueRequest(request: JSONObject, controller: MediaSession.ControllerInfo, document: String, prepared: RemoteActivation?): JSONObject {
        val playback = store ?: return failure("NotConnected")
        val queue = playback.queue
        when (request.getString("op")) {
            "queue_read" -> {
                if (request.optBoolean("reconcile")) { retireActivation(); player.pause(); checkpoint() }
                return ok()
            }
            "queue_page" -> {
                if (request.getString("expected_revision") != queue.getLong("revision").toString()) return failure("Stale")
                val offset = request.getInt("offset")
                val limit = request.getInt("limit")
                require(offset >= 0 && limit in 1..100)
                val entries = queue.getJSONArray("entries")
                val page = JSONArray()
                for (index in offset until minOf(offset + limit, entries.length())) page.put(entries.get(index))
                return ok().put("entries", page)
            }
            "queue_begin" -> {
                val begin = JSONObject(request.toString()).apply { remove("id"); remove("op"); remove("document_id") }
                UUID.fromString(begin.getString("queue_id"))
                require(begin.get("count") is Int)
                val count = begin.getInt("count")
                if (count !in 0..PlaybackStore.MAX_ENTRIES) return failure("Limit")
                require(begin.keys().asSequence().toSet() == setOf("queue_id", "expected_revision", "count", "current_entry_id", "expected_reset_epoch"))
                begin.nullableString("current_entry_id")?.let(UUID::fromString)
                require(begin.nullableCoordinate("expected_reset_epoch") == null || !begin.isNull("current_entry_id"))
                val existing = draft
                if (existing != null && existing.begin.getString("queue_id") == begin.getString("queue_id"))
                    return if (existing.begin.toString() == begin.toString()) ok() else failure("Stale")
                if (begin.nullableString("expected_revision") != queue.getLong("revision").toString()) return failure("Stale")
                draft = QueueDraft(begin, arrayOfNulls(count), controller, document)
                return ok()
            }
            "queue_chunk" -> {
                val input = draft ?: return failure("Stale")
                if (input.controller != controller || input.document != document || input.begin.getString("queue_id") != request.getString("queue_id")) return failure("Stale")
                val offset = request.getInt("offset")
                val entries = request.getJSONArray("entries")
                require(offset >= 0 && entries.length() in 1..100 && offset + entries.length() <= input.entries.size)
                for (index in 0 until entries.length()) {
                    val entry = entries.getJSONObject(index)
                    PlaybackStore.validateEntry(entry)
                    val previous = input.entries[offset + index]
                    if (previous != null && (previous.getString("id") != entry.getString("id") || previous.getString("media_id") != entry.getString("media_id"))) return failure("Stale")
                }
                for (index in 0 until entries.length()) input.entries[offset + index] = entries.getJSONObject(index)
                return ok()
            }
            "queue_cancel" -> {
                if (draft?.begin?.getString("queue_id") == request.getString("queue_id")) draft = null
                return ok()
            }
            "queue_commit" -> {
                val id = request.getString("queue_id")
                if (queue.getString("queue_id") == id) return ok()
                val input = draft ?: return failure("Stale")
                if (input.controller != controller || input.document != document || input.begin.getString("queue_id") != id || input.entries.any { it == null }) return failure("Stale")
                if (input.begin.nullableString("expected_revision") != queue.getLong("revision").toString()) return failure("Stale")
                val next = JSONObject().put("queue_id", id).put("entries", JSONArray(input.entries.toList()))
                    .put("current_entry_id", input.begin.get("current_entry_id"))
                    .put("revision", queue.getLong("revision") + 1)
                PlaybackStore.validateQueue(next)
                val selected = next.nullableString("current_entry_id")
                val entry = input.entries.firstOrNull { it?.getString("id") == selected }
                if (entry != null && retiredEpoch(entry, input.begin.nullableCoordinate("expected_reset_epoch"))) {
                    draft = null
                    return failure("Stale")
                }
                val generation = retireActivation()
                player.pause()
                checkpoint()
                if (!recorder.stop()) throw IOException("listening checkpoint was not persisted")
                if (generation != activationGeneration) return failure("Stale")
                playback.update {
                    it.put("queue", next).put("checkpoint", JSONObject.NULL)
                        .put("previous_queue", queue.takeIf { previous -> previous.getJSONArray("entries").length() > 0 } ?: JSONObject.NULL)
                }
                draft = null
                drop()
                return ok()
            }
            "queue_command" -> return queueCommand(request, prepared)
            else -> return failure("Invalid")
        }
    }

    private fun moveCursor(queue: JSONObject, delta: Int) {
        val entries = queue.getJSONArray("entries")
        val current = queue.nullableString("current_entry_id")
        val index = (0 until entries.length()).firstOrNull { entries.getJSONObject(it).getString("id") == current }
        val next = if (index == null) { if (delta < 0) entries.length() - 1 else -1 }
            else if (delta < 0) maxOf(0, index - 1) else index + 1
        queue.put("current_entry_id", if (next in 0 until entries.length()) entries.getJSONObject(next).getString("id") else JSONObject.NULL)
    }

    /** Playback commands are admitted before retiring an activation or reading a descriptor. */
    private fun queueCommandRefusal(request: JSONObject): String? {
        val command = request.getJSONObject("command")
        val kind = command.getString("kind")
        if (kind !in setOf("select", "next", "previous", "stop", "restore")) return null
        val fields = setOf("id", "op", "document_id", "queue_id", "expected_revision", "command")
        require(request.keys().asSequence().toSet() == if (kind == "select") fields + "expected_reset_epoch" else fields)
        require(request.get("queue_id") is String && request.get("expected_revision") is String)
        val queue = store?.queue ?: return "NotConnected"
        if (request.getString("queue_id") != queue.getString("queue_id") ||
            request.getString("expected_revision") != queue.getLong("revision").toString()) return "Stale"
        if (kind != "select") {
            require(command.keys().asSequence().toSet() == setOf("kind"))
            return if (kind == "restore" && undoQueue == null) "Stale" else null
        }
        require(command.keys().asSequence().toSet() == setOf("kind", "entry_id", "play", "position_ms"))
        require(command.get("play") is Boolean)
        command.nullableCoordinate("position_ms")
        val id = command.getString("entry_id")
        val entries = queue.getJSONArray("entries")
        val entry = (0 until entries.length()).asSequence().map(entries::getJSONObject).firstOrNull { it.getString("id") == id }
            ?: return "Stale"
        return if (retiredEpoch(entry, request.nullableCoordinate("expected_reset_epoch"))) "Stale" else null
    }

    private fun retiredEpoch(entry: JSONObject, epoch: Int?): Boolean =
        epoch != null && (knownEpoch(UUID.fromString(entry.getString("media_id"))) ?: epoch) > epoch

    private suspend fun queueCommand(request: JSONObject, prepared: RemoteActivation?): JSONObject {
        val playback = store ?: return failure("NotConnected")
        val old = playback.queue
        val next = JSONObject(old.toString())
        val command = request.getJSONObject("command")
        val kind = command.getString("kind")
        val entries = next.getJSONArray("entries")
        val current = next.nullableString("current_entry_id")
        val currentIndex = (0 until entries.length()).firstOrNull { entries.getJSONObject(it).getString("id") == current } ?: -1
        val exact = request.getString("queue_id") == old.getString("queue_id") && request.getString("expected_revision") == old.getLong("revision").toString()
        var play = player.playWhenReady
        var activate = false
        var positionMs: Long? = null
        val epoch = if (kind == "select") request.nullableCoordinate("expected_reset_epoch") else null
        when (kind) {
            "append", "insert-next" -> {
                val entry = command.getJSONObject("entry")
                PlaybackStore.validateEntry(entry)
                val existing = (0 until entries.length()).map(entries::getJSONObject).firstOrNull { it.getString("id") == entry.getString("id") }
                if (existing != null) return if (request.getString("queue_id") == old.getString("queue_id") && existing.getString("media_id") == entry.getString("media_id")) ok() else failure("Stale")
                if (!exact) return failure("Stale")
                if (entries.length() == PlaybackStore.MAX_ENTRIES) return failure("Limit")
                val list = (0 until entries.length()).map(entries::getJSONObject).toMutableList()
                list.add(if (kind == "append" || currentIndex < 0) list.size else currentIndex + 1, entry)
                next.put("entries", JSONArray(list))
                if (current == null) next.put("current_entry_id", entry.getString("id"))
                if (current == null) { play = false; activate = true }
            }
            "move-before" -> {
                if (currentIndex < 0) return failure("Invalid")
                val id = command.getString("entry_id")
                val before = command.nullableString("before_entry_id")
                val index = (0 until entries.length()).firstOrNull { entries.getJSONObject(it).getString("id") == id } ?: return failure("Stale")
                val destination = if (before == null) entries.length() else (0 until entries.length()).firstOrNull { entries.getJSONObject(it).getString("id") == before } ?: return failure("Stale")
                if (index <= currentIndex || destination <= currentIndex) return failure("Invalid")
                if (index == destination || index + 1 == destination) return if (request.getString("queue_id") == old.getString("queue_id")) ok() else failure("Stale")
                if (!exact) return failure("Stale")
                val list = (0 until entries.length()).map(entries::getJSONObject).toMutableList()
                val entry = list.removeAt(index)
                list.add(if (before == null) list.size else list.indexOfFirst { it.getString("id") == before }, entry)
                next.put("entries", JSONArray(list))
            }
            "remove" -> {
                val id = command.getString("entry_id")
                val index = (0 until entries.length()).firstOrNull { entries.getJSONObject(it).getString("id") == id }
                    ?: return if (request.getString("queue_id") == old.getString("queue_id")) ok() else failure("Stale")
                if (currentIndex < 0) return failure("Invalid")
                if (!exact) return failure("Stale")
                if (index < currentIndex || (index == currentIndex && (!command.getBoolean("failed_current") || !playbackFailed))) return failure("Invalid")
                if (index == currentIndex) { moveCursor(next, 1); activate = true; play = false }
                entries.remove(index)
            }
            "select" -> {
                positionMs = command.nullableCoordinate("position_ms")?.toLong()
                val id = command.getString("entry_id")
                val entry = (0 until entries.length()).asSequence().map(entries::getJSONObject).firstOrNull { it.getString("id") == id }
                    ?: return failure("Stale")
                val captured = epoch ?: prepared?.gestureEpoch
                if (!exact || retiredEpoch(entry, captured)) return failure("Stale")
                if (captured != null && prepared?.response != null) {
                    val observation = prepared.response.getJSONObject("observation")
                    if (observation.getJSONObject("state").coordinate("reset_epoch") > captured) {
                        recorder.observe(listOf(observation))
                        return failure("Stale")
                    }
                }
                play = command.getBoolean("play")
                if (positionMs == null && id == current && id == loadedEntryId && source != null && !playbackFailed && recorder.attached()) {
                    if (epoch != null && epoch != descriptor()?.coordinate("reset_epoch")) return failure("Stale")
                    if (play) {
                        resume(key(), loadId, activationGeneration, prepared)?.let { return failure(it) }
                        recordRecentPlayback()
                    } else {
                        player.pause()
                        checkpoint()
                    }
                    return ok()
                }
                next.put("current_entry_id", id)
                activate = true
            }
            "next", "previous" -> {
                if (!exact) return failure("Stale")
                if (kind == "previous" && current != null && player.currentPosition > 3_000 && loadedEntryId == current) {
                    retireActivation(); seek(0); checkpoint(); if (player.playWhenReady) recordRecentPlayback(); return ok()
                }
                moveCursor(next, if (kind == "next") 1 else -1)
                if (current == null) play = false
                activate = true
            }
            "stop" -> {
                if (!exact && source != null) return failure("Stale")
                val generation = retireActivation()
                player.pause(); checkpoint()
                if (!recorder.stop()) throw IOException("listening checkpoint was not persisted")
                if (generation != activationGeneration) return failure("Stale")
                drop(); return ok()
            }
            "restore" -> {
                if (!exact) return failure("Stale")
                val previous = undoQueue ?: return failure("Stale")
                next.put("queue_id", UUID.randomUUID().toString()).put("entries", previous.getJSONArray("entries"))
                    .put("current_entry_id", previous.get("current_entry_id"))
                activate = true; play = false
            }
            else -> return failure("Invalid")
        }
        PlaybackStore.validateQueue(next)
        val changed = next.toString() != old.toString()
        val selectionChanged = next.nullableString("current_entry_id") != current || kind == "restore"
        var generation = activationGeneration
        val admittedPreparation = prepared?.takeIf { it.accountId == account && it.generation == generation }
        if (activate || selectionChanged) {
            generation = retireActivation()
            player.pause()
            checkpoint()
            if (selectionChanged && !recorder.stop()) throw IOException("listening checkpoint was not persisted")
            if (generation != activationGeneration) return failure("Stale")
        }
        if (changed) playback.update {
            next.put("revision", old.getLong("revision") + 1)
            it.put("queue", next).put("previous_queue", JSONObject.NULL)
            if (selectionChanged) it.put("checkpoint", JSONObject.NULL)
        }
        val activated = !activate || activateCurrent(play, checkpoint = !selectionChanged, positionMs = positionMs,
            prepared = admittedPreparation?.copy(generation = generation), gestureEpoch = epoch)
        if (positionMs != null) {
            if (generation != activationGeneration) return failure("Stale")
            if (!activated) return failure("Unavailable")
        }
        if (activated && activate && play && kind in setOf("select", "next", "previous")) recordRecentPlayback()
        publish()
        return ok()
    }

    private fun loadedIntent(): LoadedIntent? {
        val owner = account ?: return null
        return LoadedIntent(activationGeneration, loadId ?: return null, loadedEntryId, key() ?: return null, owner, accountLifetime)
    }

    private fun sameOccurrence(intent: LoadedIntent): Boolean =
        intent.copy(generation = activationGeneration) == loadedIntent() &&
            device.accountId() == intent.owner && device.recentLifetime() == intent.lifetime

    /** Only an occurrence actually playing has accepted audio activation. */
    private fun recordRecentPlayback() {
        pendingRecent = loadedIntent()
        publishRecentPlaybackIfReady()
    }

    private fun publishRecentPlaybackIfReady() {
        val pending = pendingRecent ?: return
        if (pending.generation != activationGeneration || !sameOccurrence(pending)) { pendingRecent = null; return }
        if (!player.isPlaying) return
        pendingRecent = null
        device.recordRecentMedia(UUID.fromString(pending.key)) {
            pending.owner == device.accountId() && pending.lifetime == device.recentLifetime()
        }
    }

    private fun transport(kind: String) {
        val mine = retireActivation()
        scope.launch {
            val playback = store ?: return@launch
            val request = JSONObject().put("op", "queue_command").put("queue_id", playback.queue.getString("queue_id"))
                .put("expected_revision", playback.queue.getLong("revision").toString())
                .put("command", JSONObject().put("kind", kind))
            val prepared = prepareRequest(request)
            loads.withLock {
                if (mine == activationGeneration) queueCommand(request, prepared)
            }
        }
    }

    private fun restoreEndedSelection() {
        val transition = pendingEnd ?: return
        val playback = store ?: return
        if (transition.loadId == loadId && playback.queue.getString("queue_id") == transition.queueId && playback.queue.getLong("revision") == transition.revision) {
            playback.update {
                val queue = it.getJSONObject("queue")
                queue.put("current_entry_id", transition.entryId).put("revision", transition.revision + 1)
            }
        }
        pendingEnd = null
    }

    private fun retireActivation(): Long {
        pendingRecent = null
        activationStartedAt = SystemClock.elapsedRealtime()
        return ++activationGeneration
    }

    /** Explicit account departure pauses before checkpoint/delivery suspension, even when saving fails. */
    private suspend fun unbind() {
        retireActivation()
        draft = null
        player.pause()
        var failed: IOException? = null
        try {
            pendingCheckpoint?.let { (playback, checkpoint) -> playback.update { it.put("checkpoint", checkpoint) }; pendingCheckpoint = null }
            checkpoint()
            if (!recorder.stop()) throw IOException("listening checkpoint was not persisted")
        } catch (error: IOException) { failed = error }
        try { recorder.unbind() } catch (error: IOException) { failed = error }
        account = null
        accountLifetime = -1
        store?.onListeningChanged = null
        store = null
        drop()
        if (failed != null) throw failed
    }

    private var lastCheckpoint = 0L
    private fun saveCheckpoint() {
        try { checkpoint(); lastCheckpoint = SystemClock.elapsedRealtime() }
        catch (_: IOException) { // justify-ignore-error: audio stops and the unsaved checkpoint remains available for retry.
            retireActivation(); player.pause(); error = "couldn’t confirm queue change"; publish()
        }
    }

    private fun checkpoint() {
        val playback = store ?: return
        val descriptor = descriptor() ?: return
        val mediaId = key() ?: return
        val speed = player.playbackParameters.speed.toString().toDouble()
        val listening = JSONObject().put("position_ms", maxOf(0, player.currentPosition))
            .put("duration_ms", decodedDuration() ?: JSONObject.NULL)
            .put("expected_reset_epoch", recorder.resetEpoch() ?: descriptor.getLong("reset_epoch"))
            .put("episode_playback_rate", speed)
        val checkpoint = loadedEntryId?.takeIf { it == playback.queue.nullableString("current_entry_id") }?.let { entry ->
            JSONObject().put("entry_id", entry).put("listening", listening)
                .put("consumption_override_revision", recorder.overrideRevision() ?: JSONObject.NULL)
                .put("shorten_pauses", player.skipSilenceEnabled)
        }
        pendingCheckpoint = checkpoint?.let { playback to it }
        recorder.checkpoint(recordPosition = explicitStartMs == null) { envelope ->
            if (checkpoint != null) envelope.put("checkpoint", checkpoint)
            PlaybackStore.record(envelope, mediaId).put("playback_rate", speed)
                .put("pause_shortening_mode", if (player.skipSilenceEnabled) "Natural" else "Off")
        }
        pendingCheckpoint = null
    }

    private suspend fun restoreDownload() {
        val playback = store ?: return
        val entry = playback.header().optJSONObject("current_entry") ?: return drop()
        val mediaId = UUID.fromString(entry.getString("media_id"))
        val lease = try { offline.openEpisode(mediaId) }
        catch (_: LocalStateError) {
            // justify-ignore-error: retain the selected queue and local repair condition; streaming remains independently admissible.
            error = "downloaded content needs repair · open downloads to review"
            playbackFailed = true
            return drop(keepError = true)
        } ?: return drop()
        lease.close()
        activateCurrent(play = false, checkpoint = true, refresh = false)
    }

    private suspend fun activateCurrent(
        play: Boolean,
        checkpoint: Boolean,
        refresh: Boolean = true,
        positionMs: Long? = null,
        prepared: RemoteActivation? = null,
        gestureEpoch: Int? = null,
    ): Boolean {
        val playback = store ?: return false
        val entry = playback.header().optJSONObject("current_entry")
        if (entry == null) { drop(); return true }
        val entryId = entry.getString("id")
        if (loadedEntryId == entryId && source != null && !playbackFailed && recorder.attached() && checkpoint && positionMs == null) {
            if (play) return resume(key(), loadId, activationGeneration, prepared) == null
            player.pause()
            return true
        }
        val mediaId = UUID.fromString(entry.getString("media_id"))
        val generation = activationGeneration
        val activation = resolveDescriptor(mediaId, refresh, prepared)
        if (generation != activationGeneration || store !== playback || playback.queue.nullableString("current_entry_id") != entryId) {
            activation?.lease?.close()
            return false
        }
        if (activation == null) { drop(keepError = true); return false }
        val state = checkNotNull(playback.observation(mediaId)).getJSONObject("state")
        val epoch = gestureEpoch ?: prepared?.gestureEpoch ?:
            prepared?.response?.getJSONObject("observation")?.getJSONObject("state")?.coordinate("reset_epoch")
        if (epoch != null && epoch != state.coordinate("reset_epoch")) {
            activation.lease?.close()
            return false
        }
        if (checkpoint) playback.value.optJSONObject("checkpoint")?.takeIf { it.getString("entry_id") == entryId }?.let {
            val listening = it.getJSONObject("listening")
            if (listening.getLong("expected_reset_epoch") == state.getLong("reset_epoch") &&
                it.nullableLong("consumption_override_revision") == state.nullableLong("consumption_override_revision")) {
                activation.descriptor.put("playback_rate", listening.getDouble("episode_playback_rate"))
                    .put("pause_shortening_mode", if (it.getBoolean("shorten_pauses")) "Natural" else "Off")
            }
        }
        val intent = positionMs?.let { ResumeIntent.Explicit(Math.toIntExact(it)) }
            ?: if (play) ResumeIntent.Open else ResumeIntent.RestorePaused
        if (!install(activation, entryId, intent, epoch, play)) return false
        if (activation.lease != null && refresh && device.remotelyAdmitted()) refreshLoadedPlace()
        return true
    }

    private fun knownEpoch(mediaId: UUID): Int? =
        store?.observation(mediaId)?.getJSONObject("state")?.coordinate("reset_epoch")

    private fun currentMediaId(): UUID? = store?.header()?.optJSONObject("current_entry")?.let {
        UUID.fromString(it.getString("media_id"))
    }

    private fun resumeMediaId(): UUID? = if (pendingEnd != null || !recorder.attached()) currentMediaId()
        else key()?.let(UUID::fromString)

    /** Capture a candidate on the main thread; origin reads never hold the playback mutation lock. */
    private suspend fun prepareRequest(request: JSONObject): RemoteActivation? {
        val op = request.getString("op")
        if (op == "reconcile") return prepareActivation(key()?.let(UUID::fromString), preferDownload = false)
        if (op == "play") return prepareResume()
        if (op != "queue_command") return null
        val queue = store?.queue ?: return null
        val command = request.getJSONObject("command")
        val kind = command.getString("kind")
        val entries = queue.getJSONArray("entries")
        val current = queue.nullableString("current_entry_id")
        val index = (0 until entries.length()).firstOrNull { entries.getJSONObject(it).getString("id") == current }
        if (kind == "select" && command.getString("entry_id") == current &&
            current == loadedEntryId && source != null && !playbackFailed && recorder.attached() && command.isNull("position_ms")) {
            return if (command.getBoolean("play")) prepareResume() else null
        }
        val target = when (kind) {
            "select" -> (0 until entries.length()).map(entries::getJSONObject).firstOrNull { it.getString("id") == command.getString("entry_id") }
            "next", "previous" -> {
                if (kind == "previous" && current != null && player.currentPosition > 3_000 && loadedEntryId == current) return null
                val next = if (index == null) { if (kind == "previous") entries.length() - 1 else -1 }
                    else if (kind == "previous") maxOf(0, index - 1) else index + 1
                if (next in 0 until entries.length()) entries.getJSONObject(next) else null
            }
            "append", "insert-next" -> if (current == null) command.getJSONObject("entry") else null
            "restore" -> undoQueue?.let { previous ->
                val id = previous.nullableString("current_entry_id")
                val saved = previous.getJSONArray("entries")
                (0 until saved.length()).map(saved::getJSONObject).firstOrNull { it.getString("id") == id }
            }
            "remove" -> if (command.getString("entry_id") == current && index != null && index + 1 < entries.length()) entries.getJSONObject(index + 1) else null
            else -> null
        }
        return prepareActivation(target?.let { UUID.fromString(it.getString("media_id")) })
    }

    private suspend fun prepareActivation(mediaId: UUID?, preferDownload: Boolean = true): RemoteActivation? {
        if (mediaId == null) return null
        val owner = account ?: return null
        val lifetime = accountLifetime
        val generation = activationGeneration
        val epoch = knownEpoch(mediaId)
        var request = RemoteActivation(mediaId, owner, lifetime, generation, epoch, null, false, null)
        if (preferDownload && store?.record(mediaId)?.optBoolean("source_unavailable") != true) {
            try { offline.openEpisode(mediaId)?.let { it.close(); return request } }
            catch (failure: LocalStateError) { request = request.copy(localRepair = failure) }
        }
        // A preceding play can have started a session recheck; wait outside loads.
        if (device.remoteAdmission == "Checking") device.checkSession()
        if (!device.remotelyAdmitted() || device.accountId() != owner || device.recentLifetime() != lifetime) return request
        return try {
            request.copy(response = descriptorReads.withPermit { origin.player(mediaId) })
        } catch (_: IOException) {
            request // The command applies its failure only while it owns the occurrence.
        } catch (failure: NexusOriginError) {
            request.copy(refused = failure.status in setOf(403, 404, 410))
        }
    }

    /** A package lease is the complete local authority; origin admission applies only to streams. */
    private fun resolveDescriptor(mediaId: UUID, refresh: Boolean = true, prepared: RemoteActivation? = null): Activation? {
        val playback = store ?: return null
        var localRepair: LocalStateError? = null
        val unavailable = playback.record(mediaId)?.optBoolean("source_unavailable") == true
        val remote = prepared?.takeIf { it.mediaId == mediaId && it.accountId == account &&
            it.lifetime == accountLifetime && device.recentLifetime() == accountLifetime && it.generation == activationGeneration }
        val lease = if (unavailable && remote?.response == null) null else try { offline.openEpisode(mediaId) }
        catch (failure: LocalStateError) { localRepair = failure; null }
        if (remote?.response != null) {
            recorder.observe(listOf(remote.response.getJSONObject("observation")))
            if (unavailable) recorder.retry(mediaId)
        }
        if (lease != null) {
            var handedOff = false
            try {
                playback.baseline(mediaId, lease.playbackBaseline)
                recorder.refreshObservation()
                val record = checkNotNull(playback.record(mediaId)) { "episode baseline missing" }
                val descriptor = JSONObject(lease.rendition.toString()).put("media_id", mediaId.toString())
                    .put("duration_ms", lease.audioDurationMs ?: lease.rendition.get("duration_ms"))
                    .put("playback_rate", record.getDouble("playback_rate"))
                    .put("pause_shortening_mode", record.get("pause_shortening_mode"))
                handedOff = true
                return Activation(descriptor, lease)
            } finally {
                if (!handedOff) lease.close()
            }
        }
        if (!refresh) {
            playbackFailed = true
            error = if (localRepair != null) "downloaded content needs repair · open downloads to review" else "not downloaded · connect or skip"
            publish()
            return null
        }
        val activation = remote?.response
        if (activation == null) {
            playbackFailed = true
            error = if (localRepair != null || remote?.localRepair != null) "downloaded content needs repair · current episode couldn’t open"
                else if (remote?.refused == true) "episode unavailable · skip" else "episode unavailable · retry or skip"
            publish()
            return null
        }
        val descriptor = activation.getJSONObject("descriptor")
        return Activation(descriptor, null, localRepair ?: remote.localRepair)
    }

    // ---- this load's silence choice, podcast default (absent means off), and time saved ----

    private fun applyShortenPauses() {
        player.skipSilenceEnabled = source != null &&
            (sessionShortenPauses ?: (descriptor()?.nullableString("pause_shortening_mode") == "Natural"))
    }

    /**
     * Time saved = media time advanced ÷ speed − wall time, over a stretch of playing
     * with silence skipped (exoplayer's position already counts the skipped frames).
     * A seek, speed or skip-silence change discards the partial stretch.
     */
    private fun accrueSaved(discard: Boolean = false) {
        val now = SystemClock.elapsedRealtime()
        val from = savedFrom
        if (from != null && !discard) {
            val gained = (player.currentPosition - from.second) / player.playbackParameters.speed - (now - from.first)
            savedMs = maxOf(0, savedMs + gained.toLong())
        }
        val stretch = player.isPlaying && player.skipSilenceEnabled
        if (from != null && !stretch) prefs.edit { putLong(PAUSES_SAVED_MS, savedMs) }
        savedFrom = if (stretch) now to player.currentPosition else null
    }

    private fun listeningSaveFailed() {
        if (savingFailed) return
        savingFailed = true
        player.pause()
        error = "couldn’t save listening progress · retry"
        synced = false
        publish()
        savingFailed = false
    }

    private fun persistRecording(change: () -> Unit) {
        if (savingFailed) return
        try { change() } catch (_: IOException) {
            // justify-ignore-error: a failed checkpoint pauses playback and cannot be acknowledged as saved.
            listeningSaveFailed()
        }
    }

    // ---- player events ----

    override fun onIsPlayingChanged(isPlaying: Boolean) {
        device.setPlaybackActive(isPlaying)
        if (isPlaying) {
            publishRecentPlaybackIfReady()
            heardFrom = player.currentPosition
            if (error != "place-unavailable") {
                error = if (source?.optBoolean("local_content_repair") == true) "downloaded content needs repair · streaming current version" else null
            }
            playbackFailed = false
        }
        // at the end the recorder settles instead of writing
        if (player.playbackState != Player.STATE_ENDED && !installingPosition &&
            (!isPlaying || !restsAtEnd && explicitStartMs == null)) persistRecording { recorder.playing(isPlaying) }
        accrueSaved()
        ticker?.cancel()
        if (isPlaying) {
            ticker = scope.launch {
                while (true) {
                    delay(1_000)
                    accrueSaved()
                    if (SystemClock.elapsedRealtime() - lastCheckpoint >= 15_000) saveCheckpoint()
                    publish()
                }
            }
        }
        publish()
    }

    override fun onPlaybackStateChanged(playbackState: Int) {
        if (playbackState == Player.STATE_READY || playbackState == Player.STATE_ENDED) {
            explicitStartMs?.let { position ->
                explicitStartMs = null
                val duration = decodedDuration()
                if (duration != null && position >= duration) {
                    player.pause()
                    moveWithoutSampling(duration)
                }
                persistRecording { recorder.seeked(0) }
                saveCheckpoint()
            }
            publishRecentPlaybackIfReady()
        }
        if (playbackState == Player.STATE_ENDED) {
            val heardEnd = !installingSource && !installingPosition && !restsAtEnd &&
                heardFrom?.let { player.currentPosition > it } == true
            player.pause()
            if (heardEnd && recorder.ended() && pendingEnd != null) {
                val generation = activationGeneration
                val endedLoad = loadId
                scope.launch {
                    val prepared = prepareActivation(currentMediaId())
                    loads.withLock {
                        publish()
                        if (activationGeneration == generation && loadId == endedLoad && player.playbackState == Player.STATE_ENDED)
                            activateCurrent(play = true, checkpoint = false, prepared = prepared)
                    }
                }
            }
        }
        publish()
    }

    override fun onPositionDiscontinuity(oldPosition: PositionInfo, newPosition: PositionInfo, reason: Int) {
        if (reason == Player.DISCONTINUITY_REASON_SEEK && !installingPosition) {
            retireActivation()
            restoreEndedSelection()
            persistRecording { recorder.seeked(oldPosition.positionMs) }
            saveCheckpoint()
            accrueSaved(discard = true)
        }
        publish()
    }

    override fun onPlaybackParametersChanged(playbackParameters: PlaybackParameters) {
        accrueSaved(discard = true)
        publish()
    }

    override fun onSkipSilenceEnabledChanged(skipSilenceEnabled: Boolean) {
        accrueSaved(discard = true)
        publish()
    }

    override fun onPlayerError(error: PlaybackException) {
        pendingRecent = null
        playbackFailed = loadedEntryId != null && loadedEntryId == store?.queue?.nullableString("current_entry_id")
        this.error = getString(R.string.player_source_failure)
        publish()
    }

    // ---- snapshot ----

    private fun snapshot(): JSONObject = JSONObject()
        .put("snapshot_id", ++nextSnapshotId)
        .put("source", source?.let { JSONObject().put("package_id", it.get("package_id"))
            .put("descriptor", JSONObject(it.getJSONObject("descriptor").toString()).apply {
                remove("chapters"); remove("local_listening"); remove("locally_completed")
            }) } ?: JSONObject.NULL)
        .put("queue", store?.header()?.put("can_restore", undoQueue != null) ?: JSONObject.NULL)
        .put("load_id", loadId ?: JSONObject.NULL)
        .put(
            "phase",
            when {
                source == null -> "Paused"
                atEnd() -> "Ended"
                player.isPlaying -> "Playing"
                player.playbackState == Player.STATE_BUFFERING && player.playWhenReady -> "Buffering"
                else -> "Paused"
            },
        )
        .put("position_ms", maxOf(0, player.currentPosition))
        .put("duration_ms", player.duration.takeIf { it != C.TIME_UNSET && it > 0 } ?: 0)
        .put("buffered_ms", maxOf(0, player.bufferedPosition))
        // Keep the float's shortest decimal; widening it directly invents persistence precision.
        .put("rate", player.playbackParameters.speed.toString().toDouble())
        .put("shorten_pauses", player.skipSilenceEnabled)
        .put("shorten_pauses_saved_ms", savedMs)
        .put("error", error ?: JSONObject.NULL)
        .put("playback_failed", playbackFailed)
        .put("synced", synced)
        .put("consumption_revision", consumptionRevision)
        .put("listening_revision", ListeningPublication.revision().toString())

    private fun publish() {
        // Source replacement publishes only after the descriptor owns the installed media item.
        if (installingSource || key() != player.currentMediaItem?.mediaId) return
        val commands = session.player.availableCommands
        if (commands != publishedCommands) {
            publishedCommands = commands
            for (listener in controllerListeners.toList()) listener.onAvailableCommandsChanged(commands)
        }
        val event = SessionCommand(ACTION_EVENT, Bundle.EMPTY)
        val args = Bundle().apply { putString(ARG_JSON, snapshot().toString()) }
        for (controller in session.connectedControllers) {
            if (isBridge(controller)) session.sendCustomCommand(controller, event, args)
        }
    }

    /** MainActivity's controller: this app's, but not media3's own notification controller. */
    private fun isBridge(controller: MediaSession.ControllerInfo): Boolean =
        controller.packageName == packageName && !session.isMediaNotificationController(controller)

    private fun ok(): JSONObject = JSONObject().put("ok", true).put("snapshot", snapshot())

    private fun failure(code: String): JSONObject = JSONObject().put("ok", false).put("error", code)
}
