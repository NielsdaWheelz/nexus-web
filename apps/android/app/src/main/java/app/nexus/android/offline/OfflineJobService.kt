package app.nexus.android.offline

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.os.PersistableBundle
import androidx.annotation.RequiresApi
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
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import okhttp3.Dns
import okhttp3.OkHttpClient

// Reuse the two existing scheduler slots across installation upgrades.
internal const val TRANSFER_JOB_ID = 0x4e58444c
internal const val SYNC_JOB_ID = 0x4e585359
private val preparationDelays = longArrayOf(2_000, 5_000, 10_000)

internal object OfflineJobs {
    private val lock = Any()
    private var checks = 0L
    private var transfers = 0L
    private var lastUserCheck = 0L
    private const val USER_REQUESTED = "user_requested"
    private const val REQUIRED_NETWORK = "required_network"
    fun waitingForUserCheck() = synchronized(lock) { lastUserCheck != 0L }
    private val active = mutableMapOf<Int, Int?>()
    fun generation(id: Int) = synchronized(lock) { if (id == SYNC_JOB_ID) checks else transfers }

    fun begin(params: JobParameters, context: Context) = synchronized(lock) {
        active[params.jobId] = if (params.extras.containsKey(REQUIRED_NETWORK)) params.extras.getInt(REQUIRED_NETWORK)
            else context.getSystemService(JobScheduler::class.java).getPendingJob(params.jobId)?.networkType
    }
    fun stopped(id: Int) = synchronized(lock) { active.remove(id) }
    fun finish(id: Int, observed: Long, finish: (Boolean) -> Unit) = synchronized(lock) {
        active.remove(id)
        if (id == SYNC_JOB_ID && lastUserCheck <= observed) lastUserCheck = 0L
        finish(generation(id) != observed)
    }

    fun scheduleSync(context: Context, userRequested: Boolean = false) {
        if (Build.VERSION.SDK_INT < 34) return
        synchronized(lock) {
            checks++
            if (userRequested) lastUserCheck = checks
            schedule(context, SYNC_JOB_ID, JobInfo.NETWORK_TYPE_ANY, userRequested)
        }
    }

    fun userRequested(params: JobParameters) = synchronized(lock) {
        params.extras.getBoolean(USER_REQUESTED) || lastUserCheck != 0L
    }

    fun checked(generation: Long) = synchronized(lock) {
        if (lastUserCheck <= generation) lastUserCheck = 0L
    }

    fun schedule(context: Context, userRequested: Boolean = false, policyChanged: Boolean = false) {
        if (Build.VERSION.SDK_INT < 34) return
        val store = OfflineStore.get(context)
        if (!store.pins.hasTransfer()) return
        val network = if (store.policy == Policy.AnyConnected) JobInfo.NETWORK_TYPE_ANY else JobInfo.NETWORK_TYPE_UNMETERED
        synchronized(lock) {
            transfers++
            schedule(context, TRANSFER_JOB_ID, network, userRequested, policyChanged)
        }
    }

    @RequiresApi(Build.VERSION_CODES.S)
    private fun schedule(context: Context, id: Int, network: Int, userRequested: Boolean, policyChanged: Boolean = false) {
        val scheduler = context.getSystemService(JobScheduler::class.java)
        // An executing job may disappear from getPendingJob. Its generation covers
        // new work; only a changed transfer constraint needs to interrupt it.
        if (id in active && (!policyChanged || active[id] == network)) return
        val existing = scheduler.getPendingJob(id)
        if (existing?.networkType == network && (!userRequested || existing.isExpedited)) return
        val urgent = userRequested || existing?.extras?.getBoolean(USER_REQUESTED) == true
        val job = JobInfo.Builder(id, ComponentName(context, OfflineJobService::class.java))
            .setRequiredNetworkType(network).setPersisted(true)
            .setExtras(PersistableBundle().apply { putBoolean(USER_REQUESTED, urgent); putInt(REQUIRED_NETWORK, network) })
        if (urgent && scheduler.schedule(job.setExpedited(true).build()) == JobScheduler.RESULT_SUCCESS) return
        if (scheduler.schedule(job.setExpedited(false).build()) != JobScheduler.RESULT_SUCCESS)
            throw IOException("downloads could not be scheduled")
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
            OfflineJobs.checked(OfflineJobs.generation(SYNC_JOB_ID))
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
        OfflineJobs.begin(params, this)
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
                var pendingWait = 0
                var waitForPreparation: Boolean
                do {
                    waitForPreparation = false
                    generation = OfflineJobs.generation(params.jobId)
                    if (params.jobId == SYNC_JOB_ID) {
                        retry = store.pins.check(origin)
                        val urgent = OfflineJobs.userRequested(params)
                        OfflineJobs.schedule(this@OfflineJobService, urgent)
                        // A new pin may need the server to prepare its first edition. Bound
                        // foreground probes, then return to JobScheduler's ordinary backoff.
                        val wait = if (retry && OfflineJobs.waitingForUserCheck()) preparationDelays.getOrNull(pendingWait) else null
                        if (wait != null) {
                            delay(wait)
                            pendingWait++
                            waitForPreparation = true
                        } else OfflineJobs.checked(generation)
                    } else store.pins.transfer(origin)
                } while (waitForPreparation || generation != OfflineJobs.generation(params.jobId))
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
