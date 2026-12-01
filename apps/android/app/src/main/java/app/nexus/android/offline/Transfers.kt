package app.nexus.android.offline

import android.content.Context
import android.net.Uri
import android.os.SystemClock
import android.os.Handler
import android.os.HandlerThread
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.exoplayer.ExoPlaybackException
import androidx.media3.exoplayer.DefaultRendererCapabilitiesList
import androidx.media3.exoplayer.source.TrackGroupArray
import com.google.common.util.concurrent.ListenableFuture
import androidx.media3.exoplayer.RendererCapabilities
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.inspector.MetadataRetriever
import kotlinx.coroutines.runInterruptible
import kotlinx.coroutines.android.asCoroutineDispatcher
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.ExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

internal class TransferFailure(val reason: String, val retryable: Boolean, cause: Throwable? = null) : Exception(reason, cause)
internal class AudioMeta(val byteCount: Long, val mime: String, val durationMs: Long?)
/**
 * Capability renderers need one real looper, including lazy spatializer/receiver
 * registration and release. Future waits and codec capability probes stay off
 * the app/player looper; this private looper never owns playback or focus.
 */
@OptIn(UnstableApi::class)
internal suspend fun inspectAudio(context: Context, file: File): AudioMeta {
    val thread = HandlerThread("nexus-audio-inspection").apply { start() }
    val dispatcher = Handler(thread.looper).asCoroutineDispatcher()
    try {
        return runInterruptible(dispatcher) {
            val retriever = MetadataRetriever.Builder(context, MediaItem.fromUri(Uri.fromFile(file)))
                .setMediaSourceFactory(DefaultMediaSourceFactory(DefaultDataSource.Factory(context))).build()
            var capabilities: DefaultRendererCapabilitiesList? = null
            var tracksFuture: ListenableFuture<TrackGroupArray>? = null
            var durationFuture: ListenableFuture<Long>? = null
            var primary: Throwable? = null
            val deadline = SystemClock.elapsedRealtime() + 30_000
            try {
                val renderers = DefaultRendererCapabilitiesList.Factory(context).createRendererCapabilitiesList()
                capabilities = renderers
                val tracks = retriever.retrieveTrackGroups().also { tracksFuture = it }
                val duration = retriever.retrieveDurationUs().also { durationFuture = it }
                val groups = tracks.get((deadline - SystemClock.elapsedRealtime()).coerceAtLeast(1), TimeUnit.MILLISECONDS)
                var mime: String? = null
                for (index in 0 until groups.length) {
                    val group = groups.get(index)
                    for (track in 0 until group.length) {
                        val format = group.getFormat(track)
                        if (!MimeTypes.isAudio(format.sampleMimeType) || format.drmInitData != null || format.cryptoType != C.CRYPTO_TYPE_NONE) continue
                        if (renderers.rendererCapabilities.any { renderer ->
                            renderer.trackType == C.TRACK_TYPE_AUDIO && RendererCapabilities.getFormatSupport(renderer.supportsFormat(format)) == C.FORMAT_HANDLED
                        }) mime = format.sampleMimeType
                    }
                }
                if (mime == null) throw TransferFailure("Invalid", false)
                val durationUs = duration.get((deadline - SystemClock.elapsedRealtime()).coerceAtLeast(1), TimeUnit.MILLISECONDS)
                AudioMeta(file.length(), mime, durationUs.takeIf { it != C.TIME_UNSET && it >= 0 }?.div(1000))
            } catch (error: Throwable) {
                val failure = when (error) {
                    is ExoPlaybackException, is ExecutionException, is TimeoutException -> TransferFailure("Invalid", false, error)
                    else -> error
                }
                primary = failure
                throw failure
            } finally {
                var cleanup: Throwable? = null
                fun close(action: () -> Unit) {
                    try { action() } catch (error: Throwable) {
                        val previous = cleanup
                        if (previous == null) cleanup = error else previous.addSuppressed(error)
                    }
                }
                close { tracksFuture?.cancel(true) }
                close { durationFuture?.cancel(true) }
                close { retriever.close() }
                close { capabilities?.release() }
                val inspectionFailure = primary
                cleanup?.let { error -> if (inspectionFailure == null) throw error else inspectionFailure.addSuppressed(error) }
            }
        }
    } finally { thread.quitSafely() }
}

internal fun digest(file: File): String {
    val hash = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
        val buffer = ByteArray(64 * 1024)
        while (true) { val count = input.read(buffer); if (count == -1) break; hash.update(buffer, 0, count) }
    }
    return hash.digest().joinToString("") { "%02x".format(it) }
}
