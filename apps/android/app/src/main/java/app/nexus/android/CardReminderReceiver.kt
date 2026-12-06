package app.nexus.android

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.time.DateTimeException
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.UUID

class CardReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        CardsReminder.receive(context, intent.action)
    }
}

internal object CardsReminder {
    private const val ALARM = "app.nexus.android.CARDS_REMINDER"
    private const val CHANNEL = "card-review"
    private const val NOTIFICATION = 430
    private const val DEFAULT_MINUTE = 9 * 60
    private const val ALARM_FLAGS = PendingIntent.FLAG_ONE_SHOT or PendingIntent.FLAG_IMMUTABLE

    private fun preferences(context: Context) =
        context.getSharedPreferences("cards-reminder", Context.MODE_PRIVATE)

    private fun alarmIntent(context: Context) =
        Intent(context, CardReminderReceiver::class.java).setAction(ALARM)

    private fun cancelAlarm(context: Context) {
        val pending = PendingIntent.getBroadcast(context, 0, alarmIntent(context), ALARM_FLAGS or PendingIntent.FLAG_NO_CREATE)
            ?: return
        context.getSystemService(AlarmManager::class.java).cancel(pending)
        pending.cancel()
    }

    private fun allowed(context: Context): Boolean {
        val notifications = context.getSystemService(NotificationManager::class.java)
        return (Build.VERSION.SDK_INT < 33 ||
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
            notifications.areNotificationsEnabled() &&
            notifications.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE
    }

    private fun arm(context: Context, prefs: SharedPreferences) {
        if (prefs.getString("account", null) == null || !prefs.getBoolean("enabled", false) || !allowed(context)) return
        val now = ZonedDateTime.now()
        val minute = prefs.getInt("minute_of_day", DEFAULT_MINUTE).toLong()
        val today = now.toLocalDate()
        val target = today.atStartOfDay().plusMinutes(minute).atZone(now.zone)
        val next = if (target.isAfter(now)) target else today.plusDays(1).atStartOfDay().plusMinutes(minute).atZone(now.zone)
        val pending = PendingIntent.getBroadcast(context, 0, alarmIntent(context), ALARM_FLAGS)
        context.getSystemService(AlarmManager::class.java)
            .setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.toInstant().toEpochMilli(), pending)
    }

    private fun SharedPreferences.Editor.save() {
        if (!commit()) throw LocalStateError("E_LOCAL_STATE_IO", "cards reminder could not be saved")
    }

    @Synchronized
    fun bind(context: Context, account: UUID, zone: String) {
        val prefs = preferences(context)
        val sameAccount = prefs.getString("account", null) == account.toString()
        if (sameAccount && prefs.getString("zone", null) == zone) return
        val edit = prefs.edit()
        if (sameAccount) edit.remove("forecast") else edit.clear()
        edit.putString("account", account.toString()).putString("zone", zone).save()
    }

    @Synchronized
    fun ensureArmed(context: Context) {
        if (PendingIntent.getBroadcast(context, 0, alarmIntent(context), ALARM_FLAGS or PendingIntent.FLAG_NO_CREATE) == null) {
            arm(context, preferences(context))
        }
    }

    @Synchronized
    fun clear(context: Context) {
        preferences(context).edit().clear().save()
        cancelAlarm(context)
        context.getSystemService(NotificationManager::class.java).cancel(NOTIFICATION)
    }

    @Synchronized
    fun read(context: Context): JSONObject {
        val prefs = preferences(context)
        val permitted = allowed(context)
        val enabled = prefs.getBoolean("enabled", false)
        return JSONObject().put("enabled", enabled && permitted)
            .put("minute_of_day", prefs.getInt("minute_of_day", DEFAULT_MINUTE))
            .put("permission_denied", !permitted && (enabled || prefs.getBoolean("permission_denied", false)))
    }

    @Synchronized
    fun update(context: Context, account: UUID, enabled: Boolean, minute: Int): JSONObject {
        require(minute in 0..1439)
        val prefs = preferences(context)
        require(prefs.getString("account", null) == account.toString())
        val permitted = enabled && allowed(context)
        val timingChanged = prefs.getBoolean("enabled", false) != permitted ||
            prefs.getInt("minute_of_day", DEFAULT_MINUTE) != minute
        prefs.edit().putBoolean("enabled", permitted).putInt("minute_of_day", minute)
            .putBoolean("permission_denied", enabled && !permitted).save()
        if (timingChanged || !permitted) cancelAlarm(context)
        if (permitted) ensureArmed(context)
        else context.getSystemService(NotificationManager::class.java).cancel(NOTIFICATION)
        return read(context)
    }

    @Synchronized
    fun saveForecast(context: Context, forecast: JSONObject) {
        val prefs = preferences(context)
        if (prefs.getString("account", null) != forecast.getString("account_id") ||
            prefs.getString("zone", null) != forecast.getString("zone")) return
        val counts = forecast.getJSONObject("counts")
        val dates = try { counts.keys().asSequence().map(LocalDate::parse).sorted().toList() }
        catch (_: DateTimeException) { throw IllegalArgumentException("invalid forecast date") }
        require(dates.size == 7 && dates.withIndex().all { (offset, date) ->
            val count = counts.get(date.toString())
            date == dates.first().plusDays(offset.toLong()) && count is Int && count >= 0
        })
        val recorded = counts.toString()
        if (prefs.getString("forecast", null) != recorded) prefs.edit().putString("forecast", recorded).save()
    }

    @Synchronized
    fun receive(context: Context, action: String?) {
        val prefs = preferences(context)
        when (action) {
            ALARM, Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_TIMEZONE_CHANGED, Intent.ACTION_TIME_CHANGED -> Unit
            else -> return
        }
        cancelAlarm(context)
        arm(context, prefs)
        if (action == ALARM) notifyIfDue(context, prefs)
    }

    @SuppressLint("MissingPermission")
    private fun notifyIfDue(context: Context, prefs: SharedPreferences) {
        if (prefs.getString("account", null) == null || !prefs.getBoolean("enabled", false) || !allowed(context)) return
        val localToday = LocalDate.now().toString()
        if ((prefs.getString("last_notified_on", null) ?: "") >= localToday) return
        val zone = prefs.getString("zone", null) ?: return
        val accountToday = try { LocalDate.now(ZoneId.of(zone)).toString() }
        catch (_: DateTimeException) { return }
        val counts = JSONObject(prefs.getString("forecast", null) ?: return)
        val date = minOf(accountToday, counts.keys().asSequence().max())
        if (counts.optInt(date, 0) == 0) return

        val notifications = context.getSystemService(NotificationManager::class.java)
        notifications.createNotificationChannel(NotificationChannel(CHANNEL, "card review", NotificationManager.IMPORTANCE_DEFAULT))
        val open = Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.NEXUS_BASE_URL.trimEnd('/') + "/cards"), context, MainActivity::class.java)
        val tap = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE)
        prefs.edit().putString("last_notified_on", localToday).save()
        notifications.notify(NOTIFICATION, NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_nexus)
            .setContentTitle("cards due")
            .setContentIntent(tap)
            .setAutoCancel(true)
            .build())
    }
}
