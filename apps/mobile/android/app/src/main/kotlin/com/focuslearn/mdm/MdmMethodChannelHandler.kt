package com.focuslearn.mdm

import android.app.Activity
import android.content.Context
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel

class MdmMethodChannelHandler(
    private val context: Context,
    private val activityProvider: () -> Activity?,
) : MethodChannel.MethodCallHandler {

    companion object {
        const val CHANNEL = "com.focuslearn.mdm/control"

        fun register(
            messenger: BinaryMessenger,
            context: Context,
            activityProvider: () -> Activity?,
        ) {
            val channel = MethodChannel(messenger, CHANNEL)
            channel.setMethodCallHandler(MdmMethodChannelHandler(context, activityProvider))
        }
    }

    private val controller = MdmPolicyController(context)

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "isDeviceOwner" -> result.success(controller.isDeviceOwner())
            "lockNow" -> result.success(controller.lockNow())
            "reboot" -> result.success(controller.reboot())
            "wipeDevice" -> {
                val confirmed = call.argument<Boolean>("confirmed") ?: false
                result.success(controller.wipeDevice(confirmed))
            }
            "applyPolicy" -> {
                val policyJson = call.argument<String>("policyJson")
                if (policyJson.isNullOrBlank()) {
                    result.error("INVALID_ARGS", "policyJson is required", null)
                    return
                }
                result.success(controller.applyPolicy(policyJson, activityProvider()))
            }
            "startManagedService" -> {
                MdmForegroundService.start(context)
                result.success(true)
            }
            "drainNotificationAuditLogs" -> {
                result.success(NotificationAuditBuffer.drainAll(context))
            }
            else -> result.notImplemented()
        }
    }
}
