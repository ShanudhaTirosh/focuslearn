package com.focuslearn.mdm

import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MdmMethodChannelHandler.register(
            messenger = flutterEngine.dartExecutor.binaryMessenger,
            context = applicationContext,
            activityProvider = { this },
        )
        MdmTelemetryWorker.schedule(applicationContext)
    }
}
