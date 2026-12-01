package com.focuslearn.mdm

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

object NotificationAuditBuffer {
    private const val PREF_NAME = "focuslearn_notif_audit_buffer"
    private const val KEY_QUEUE = "queued_logs"
    private const val MAX_BUFFERED = 200

    @Synchronized
    fun enqueue(
        context: Context,
        sourcePackage: String,
        title: String,
        bodyPreview: String,
        capturedAtMs: Long,
    ) {
        val prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
        val arr = JSONArray(prefs.getString(KEY_QUEUE, "[]") ?: "[]")
        if (arr.length() >= MAX_BUFFERED) {
            arr.remove(0)
        }
        arr.put(
            JSONObject()
                .put("source_package", sourcePackage)
                .put("subject_or_title", title)
                .put("body_preview", bodyPreview)
                .put("captured_at_ms", capturedAtMs),
        )
        prefs.edit().putString(KEY_QUEUE, arr.toString()).apply()
    }

    @Synchronized
    fun drainAll(context: Context): String {
        val prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_QUEUE, "[]") ?: "[]"
        prefs.edit().putString(KEY_QUEUE, "[]").apply()
        return raw
    }
}
