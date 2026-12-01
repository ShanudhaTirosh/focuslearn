package com.focuslearn.mdm

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.UserManager

/**
 * Device Owner receiver for school-owned student devices.
 * Enforces baseline anti-tamper protections immediately upon provisioning.
 */
class FocusLearnDeviceAdminReceiver : DeviceAdminReceiver() {

    companion object {
        fun getComponentName(context: Context): ComponentName =
            ComponentName(context.applicationContext, FocusLearnDeviceAdminReceiver::class.java)
    }

    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
        val admin = getComponentName(context)
        if (dpm.isDeviceOwnerApp(context.packageName)) {
            applyBaselineProtections(context, dpm, admin)
        }
    }

    override fun onProfileProvisioningComplete(context: Context, intent: Intent) {
        super.onProfileProvisioningComplete(context, intent)
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
        val admin = getComponentName(context)
        if (dpm.isDeviceOwnerApp(context.packageName)) {
            applyBaselineProtections(context, dpm, admin)
        }
    }

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
        MdmPolicyStore(context).recordLocalTamperEvent("admin_disable_requested")
        return "This school-owned device is managed by FocusLearn MDM. Contact your school IT administrator."
    }

    private fun applyBaselineProtections(
        context: Context,
        dpm: DevicePolicyManager,
        admin: ComponentName,
    ) {
        dpm.setUninstallBlocked(admin, context.packageName, true)
        dpm.addUserRestriction(admin, UserManager.DISALLOW_FACTORY_RESET)
        dpm.addUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT)
        dpm.addUserRestriction(admin, UserManager.DISALLOW_ADD_USER)
        dpm.addUserRestriction(admin, UserManager.DISALLOW_DEBUGGING_FEATURES)
        dpm.addUserRestriction(admin, UserManager.DISALLOW_UNINSTALL_APPS)
    }
}
