import 'dart:convert';
import 'package:flutter/services.dart';

class MdmBridge {
  static const MethodChannel _channel = MethodChannel('com.focuslearn.mdm/control');

  Future<bool> isDeviceOwner() async {
    final result = await _channel.invokeMethod<bool>('isDeviceOwner');
    return result ?? false;
  }

  Future<bool> startManagedService() async {
    final result = await _channel.invokeMethod<bool>('startManagedService');
    return result ?? false;
  }

  Future<bool> applyPolicy(Map<String, dynamic> policy) async {
    final result = await _channel.invokeMethod<bool>('applyPolicy', {
      'policyJson': jsonEncode(policy),
    });
    return result ?? false;
  }

  Future<bool> lockNow() async {
    final result = await _channel.invokeMethod<bool>('lockNow');
    return result ?? false;
  }

  Future<List<Map<String, dynamic>>> drainNotificationAuditLogs() async {
    final raw = await _channel.invokeMethod<String>('drainNotificationAuditLogs');
    if (raw == null || raw.isEmpty) return [];
    final decoded = jsonDecode(raw) as List<dynamic>;
    return decoded.cast<Map<String, dynamic>>();
  }
}
