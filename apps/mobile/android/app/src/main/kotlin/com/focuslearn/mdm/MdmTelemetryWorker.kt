package com.focuslearn.mdm

import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/**
 * Periodic WorkManager job (every 15 min) that collects battery, foreground app,
 * daily app usage totals, and buffered notification audit logs, then posts them
 * to the Supabase telemetry Edge Function when online.
 */
class MdmTelemetryWorker(
    appContext: Context,
    params: WorkerParameters,
) : Worker(appContext, params) {

    companion object {
        private const val WORK_NAME = "focuslearn_mdm_telemetry"

        fun schedule(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val request = PeriodicWorkRequestBuilder<MdmTelemetryWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 1, TimeUnit.MINUTES)
                .build()

            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request,
            )
        }
    }

    override fun doWork(): Result {
        val (batteryPct, isCharging) = readBatteryState()
        val usageList = readDailyUsageStats()
        val foregroundApp = usageList.firstOrNull()?.optString("package_name")
        val notifLogs = JSONArray(NotificationAuditBuffer.drainAll(applicationContext))

        val payload = JSONObject()
            .put("battery_pct", batteryPct)
            .put("is_charging", isCharging)
            .put("foreground_app", foregroundApp ?: JSONObject.NULL)
            .put("usage_stats", JSONArray(usageList))
            .put("notification_logs", notifLogs)

        val prefs = applicationContext.getSharedPreferences("focuslearn_mdm_runtime", Context.MODE_PRIVATE)
        val endpoint = prefs.getString("telemetry_endpoint", null)
        val bearer = prefs.getString("device_jwt", null)

        if (endpoint.isNullOrBlank() || bearer.isNullOrBlank()) {
            // Device not yet signed in; skip until authenticated
            return Result.success()
        }

        return runCatching {
            val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 10_000
                readTimeout = 10_000
                doOutput = true
                setRequestProperty("Authorization", "Bearer $bearer")
                setRequestProperty("Content-Type", "application/json")
            }
            conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            conn.disconnect()
            if (code in 200..299) Result.success() else Result.retry()
        }.getOrElse {
            Result.retry()
        }
    }

    private fun readBatteryState(): Pair<Int, Boolean> {
        val intent = applicationContext.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val status = intent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val pct = if (level >= 0 && scale > 0) (level * 100) / scale else 0
        val charging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL
        return pct to charging
    }

    private fun readDailyUsageStats(): List<JSONObject> {
        val usm = applicationContext.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val end = System.currentTimeMillis()
        val start = end - TimeUnit.HOURS.toMillis(24)
        val stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, end) ?: return emptyList()
        return stats
            .filter { it.totalTimeInForeground > 0 }
            .sortedByDescending { it.lastTimeUsed }
            .take(50)
            .map {
                JSONObject()
                    .put("package_name", it.packageName)
                    .put("foreground_ms", it.totalTimeInForeground)
            }
    }
}
