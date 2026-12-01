package app.nexus.android.offline

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.Build
import app.nexus.android.DeviceSession
import app.nexus.android.NexusOriginClient
import app.nexus.android.NexusOriginError
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import okhttp3.Dns
import okhttp3.OkHttpClient

// Reuse the two existing scheduler slots across installation upgrades.
internal const val TRANSFER_JOB_ID = 0x4e58444c
internal const val SYNC_JOB_ID = 0x4e585359

internal object OfflineJobs {
    private val lock = Any()
    private var checks = 0L
    private var transfers = 0L
    private val active = mutableSetOf<Int>()
    fun generation(id: Int) = synchronized(lock) { if (id == SYNC_JOB_ID) checks else transfers }

    fun begin(id: Int) = synchronized(lock) { active.add(id) }
    fun stopped(id: Int) = synchronized(lock) { active.remove(id) }
    fun finish(id: Int, observed: Long, finish: (Boolean) -> Unit) = synchronized(lock) {
        active.remove(id)
        finish(generation(id) != observed)
    }

    fun scheduleSync(context: Context, delayMs: Long) {
        if (Build.VERSION.SDK_INT < 34) return
        synchronized(lock) { checks++; schedule(context,SYNC_JOB_ID, JobInfo.NETWORK_TYPE_ANY, delayMs) }
    }

    fun schedule(context: Context) {
        if (Build.VERSION.SDK_INT < 34) return
        val store = OfflineStore.get(context)
        if (!store.pins.hasTransfer()) return
        val network = if (store.policy == Policy.AnyConnected) JobInfo.NETWORK_TYPE_ANY else JobInfo.NETWORK_TYPE_UNMETERED
        synchronized(lock) { transfers++; schedule(context,TRANSFER_JOB_ID,network,0) }
    }

    private fun schedule(context: Context, id: Int, network: Int, delayMs: Long) {
        val scheduler = context.getSystemService(JobScheduler::class.java)
        if (id in active && scheduler.getPendingJob(id)?.networkType == network) return
        val request = JobInfo.Builder(id, ComponentName(context, OfflineJobService::class.java))
            .setRequiredNetworkType(network).setPersisted(true).setMinimumLatency(delayMs).build()
        if (scheduler.schedule(request) != JobScheduler.RESULT_SUCCESS) throw IOException("downloads could not be scheduled")
    }
}

class OfflineJobService : JobService() {
    companion object {
        private val workers = ConcurrentHashMap.newKeySet<Job>()
        suspend fun stopForSignOut(context: Context) {
            val scheduler = context.getSystemService(JobScheduler::class.java)
            scheduler.cancel(TRANSFER_JOB_ID); scheduler.cancel(SYNC_JOB_ID)
            val running = workers.toList()
            running.forEach { it.cancel() }
            running.forEach { it.join() }
        }
    }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val running = ConcurrentHashMap<JobParameters, Job>()

    override fun onStartJob(params: JobParameters): Boolean {
        if (Build.VERSION.SDK_INT < 34) return false
        val http = params.network?.let { network ->
            OkHttpClient.Builder().socketFactory(network.socketFactory).dns(object : Dns {
                override fun lookup(hostname: String) = network.getAllByName(hostname).toList()
            }).build()
        } ?: return false
        OfflineJobs.begin(params.jobId)
        val job = scope.launch(start = CoroutineStart.LAZY) {
            var retry = false
            var generation = OfflineJobs.generation(params.jobId)
            try {
                val device = DeviceSession.get(this@OfflineJobService)
                device.initialize()
                device.checkSession()
                val store = OfflineStore.get(this@OfflineJobService)
                if (device.accountId() == null || device.accountId() != store.account) return@launch
                if (!device.remotelyAdmitted()) { retry = device.remoteAdmission in setOf("Checking","Unavailable"); return@launch }
                val origin = NexusOriginClient(http = http)
                do {
                    generation = OfflineJobs.generation(params.jobId)
                    if (params.jobId == SYNC_JOB_ID) {
                        retry = store.pins.check(origin)
                        OfflineJobs.schedule(this@OfflineJobService)
                    } else store.pins.transfer(origin)
                } while (generation != OfflineJobs.generation(params.jobId))
            } catch (e: CancellationException) { throw e }
            catch (e: IOException) { retry = true }
            catch (e: NexusOriginError) { retry = e.status >= 500 || e.status == 429 }
            catch (e: org.json.JSONException) { android.util.Log.e("NexusDownloads","invalid download response",e) }
            catch (e: IllegalArgumentException) { android.util.Log.e("NexusDownloads","invalid download receipt",e) }
            finally {
                if (running.remove(params) != null) OfflineJobs.finish(params.jobId,generation) { newer ->
                    jobFinished(params,retry || newer)
                }
            }
        }
        running[params] = job
        workers.add(job)
        job.invokeOnCompletion { workers.remove(job) }
        job.start()
        return true
    }
    override fun onStopJob(params: JobParameters): Boolean {
        OfflineJobs.stopped(params.jobId)
        running.remove(params)?.cancel()
        return true
    }
    override fun onDestroy() { scope.cancel(); super.onDestroy() }
}
