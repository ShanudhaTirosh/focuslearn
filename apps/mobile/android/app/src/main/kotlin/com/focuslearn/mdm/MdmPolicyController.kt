package com.focuslearn.mdm

import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import android.os.UserManager
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONArray
import org.json.JSONObject

data class MdmPolicy(
    val version: Int,
    val filterMode: String, // "allowlist" or "blocklist"
    val packages: List<String>,
    val cameraDisabled: Boolean,
    val screenCaptureDisabled: Boolean,
    val usbFileTransferDisabled: Boolean,
    val bluetoothDisabled: Boolean,
    val wifiConfigLocked: Boolean,
    val unknownSourcesBlocked: Boolean,
    val vpnConfigLocked: Boolean,
    val kioskModeEnabled: Boolean,
    val kioskPackages: List<String>,
    val dailyScreenLimitMinutes: Int,
) {
    companion object {
        fun fromJson(json: JSONObject): MdmPolicy {
            fun jsonArrayToList(arr: JSONArray?): List<String> {
                if (arr == null) return emptyList()
                return (0 until arr.length()).mapNotNull { arr.optString(it).takeIf { s -> s.isNotBlank() } }
            }
            return MdmPolicy(
                version = json.optInt("policy_version", 1),
                filterMode = json.optString("filter_mode", "blocklist"),
                packages = jsonArrayToList(json.optJSONArray("packages")),
                cameraDisabled = json.optBoolean("camera_disabled", false),
                screenCaptureDisabled = json.optBoolean("screen_capture_disabled", false),
                usbFileTransferDisabled = json.optBoolean("usb_file_transfer_disabled", true),
                bluetoothDisabled = json.optBoolean("bluetooth_disabled", false),
                wifiConfigLocked = json.optBoolean("wifi_config_locked", true),
                unknownSourcesBlocked = json.optBoolean("unknown_sources_blocked", true),
                vpnConfigLocked = json.optBoolean("vpn_config_locked", true),
                kioskModeEnabled = json.optBoolean("kiosk_mode_enabled", false),
                kioskPackages = jsonArrayToList(json.optJSONArray("kiosk_packages")),
                dailyScreenLimitMinutes = json.optInt("daily_screen_limit_minutes", 240),
            )
        }
    }
}

class MdmPolicyStore(context: Context) {
    private val prefs: SharedPreferences

    init {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        prefs = EncryptedSharedPreferences.create(
            context,
            "focuslearn_mdm_secure_prefs",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }

    fun savePolicyJson(rawJson: String) {
        prefs.edit().putString("active_policy_json", rawJson).apply()
    }

    fun loadPolicy(): MdmPolicy? {
        val raw = prefs.getString("active_policy_json", null) ?: return null
        return runCatching { MdmPolicy.fromJson(JSONObject(raw)) }.getOrNull()
    }

    fun recordLocalTamperEvent(event: String) {
        val existing = prefs.getString("pending_tamper_events", "[]") ?: "[]"
        val arr = JSONArray(existing)
        arr.put(JSONObject().put("event", event).put("ts", System.currentTimeMillis()))
        prefs.edit().putString("pending_tamper_events", arr.toString()).apply()
    }
}

class MdmPolicyController(private val context: Context) {
    private val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
    private val admin: ComponentName = FocusLearnDeviceAdminReceiver.getComponentName(context)
    private val store = MdmPolicyStore(context)

    fun isDeviceOwner(): Boolean = dpm.isDeviceOwnerApp(context.packageName)

    fun lockNow(): Boolean {
        if (!isDeviceOwner()) return false
        dpm.lockNow()
        return true
    }

    fun reboot(): Boolean {
        if (!isDeviceOwner() || Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return false
        dpm.reboot(admin)
        return true
    }

    fun wipeDevice(confirmed: Boolean): Boolean {
        if (!isDeviceOwner() || !confirmed) return false
        dpm.wipeData(0)
        return true
    }

    fun applyPolicy(rawJson: String, activity: Activity? = null): Boolean {
        if (!isDeviceOwner()) return false
        val policy = MdmPolicy.fromJson(JSONObject(rawJson))
        store.savePolicyJson(rawJson)

        dpm.setCameraDisabled(admin, policy.cameraDisabled)
        dpm.setScreenCaptureDisabled(admin, policy.screenCaptureDisabled)

        toggleRestriction(UserManager.DISALLOW_USB_FILE_TRANSFER, policy.usbFileTransferDisabled)
        toggleRestriction(UserManager.DISALLOW_BLUETOOTH, policy.bluetoothDisabled)
        toggleRestriction(UserManager.DISALLOW_CONFIG_WIFI, policy.wifiConfigLocked)
        toggleRestriction(UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES, policy.unknownSourcesBlocked)
        toggleRestriction(UserManager.DISALLOW_CONFIG_VPN, policy.vpnConfigLocked)

        if (policy.packages.isNotEmpty()) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && policy.filterMode == "blocklist") {
                dpm.setPackagesSuspended(admin, policy.packages.toTypedArray(), true)
            }
        }

        val kioskPkgs = (policy.kioskPackages + context.packageName).distinct().toTypedArray()
        dpm.setLockTaskPackages(admin, if (policy.kioskModeEnabled) kioskPkgs else emptyArray())
        if (activity != null) {
            if (policy.kioskModeEnabled) {
                activity.startLockTask()
            } else {
                runCatching { activity.stopLockTask() }
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && policy.vpnConfigLocked) {
            runCatching {
                dpm.setAlwaysOnVpnPackage(admin, context.packageName, true)
            }
        }
        return true
    }

    fun reApplyCachedPolicy() {
        val raw = MdmPolicyStore(context).loadPolicy() ?: return
        if (!isDeviceOwner()) return
        dpm.setCameraDisabled(admin, raw.cameraDisabled)
        dpm.setScreenCaptureDisabled(admin, raw.screenCaptureDisabled)
    }

    private fun toggleRestriction(restriction: String, enabled: Boolean) {
        if (enabled) {
            dpm.addUserRestriction(admin, restriction)
        } else {
            dpm.clearUserRestriction(admin, restriction)
        }
    }
}
