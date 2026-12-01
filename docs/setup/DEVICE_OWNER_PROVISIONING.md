# FocusLearn Device Owner Provisioning Guide (Android)

## 1. Prerequisites
- Factory-reset school-owned Android device (Android 10+ recommended).
- Signed release APK hosted over HTTPS (e.g. `https://eduapp-files.shanutechx.com/focuslearn-student.apk`) with its SHA-256 package checksum.
- Recorded `consents` row in Postgres (school representative + parent/guardian acknowledgement).

## 2. QR Code Provisioning (Recommended for School Rollouts)
Generate a QR code containing the following JSON payload and scan it on the Android Welcome screen (tap 6 times anywhere on the welcome screen):

```json
{
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME": "com.focuslearn.mdm/com.focuslearn.mdm.FocusLearnDeviceAdminReceiver",
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION": "https://eduapp-files.shanutechx.com/focuslearn-student.apk",
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_CHECKSUM": "<URL_SAFE_BASE64_SHA256>",
  "android.app.extra.PROVISIONING_SKIP_ENCRYPTION": false,
  "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
    "enrollment_server": "https://eduapp-api.shanutechx.com",
    "school_id": "school-pilot-01"
  }
}
```

## 3. ADB Provisioning (Lab / Testing Only)
On a freshly factory-reset device with no Google accounts added yet:
```bash
adb install -r build/app/outputs/flutter-apk/app-release.apk
adb shell dpm set-device-owner com.focuslearn.mdm/com.focuslearn.mdm.FocusLearnDeviceAdminReceiver
```

## 4. Testing Checklist
- [ ] `isDeviceOwner()` returns `true` after provisioning.
- [ ] Persistent notification ("FocusLearn Managed Device") appears and cannot be swiped away.
- [ ] Uninstall, Factory Reset, Safe Boot, and USB Debugging are blocked by `UserManager` restrictions.
- [ ] Remote `lock`, `enter_kiosk`, and `sync_policy` commands execute both online (FCM) and offline (cached in `EncryptedSharedPreferences`).
- [ ] Remote `wipe` is rejected unless `wipe_confirm_phrase` matches `CONFIRM_WIPE_<device_id_prefix>`.
- [ ] `pgTAP` RLS tests pass (`anon` sees 0 rows; student sees only own device).
