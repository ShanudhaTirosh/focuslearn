package com.focuslearn.mdm

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Captures notifications on school-owned managed devices when explicit school/guardian
 * consent is granted. Never attempts to bypass OS sandboxing or decrypt E2EE app databases.
 */
class ManagedNotificationAuditService : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val pkg = sbn.packageName ?: return
        // Ignore system & FocusLearn's own persistent notification
        if (pkg == packageName || pkg == "android" || pkg == "com.android.systemui") return

        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.take(160) ?: ""
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.take(300) ?: ""

        if (title.isBlank() && text.isBlank()) return
        // Enqueue via local buffer / WorkManager sync (implementation hooks into app sync worker)
        NotificationAuditBuffer.enqueue(
            context = applicationContext,
            sourcePackage = pkg,
            title = title,
            bodyPreview = text,
            capturedAtMs = sbn.postTime,
        )
    }
}
