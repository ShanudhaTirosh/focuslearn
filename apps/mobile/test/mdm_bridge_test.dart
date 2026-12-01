import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:focuslearn_student/mdm/mdm_bridge.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  const channel = MethodChannel('com.focuslearn.mdm/control');

  tearDown(() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, null);
  });

  test('MdmBridge.isDeviceOwner returns true when native reports owner', () async {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, (call) async {
      if (call.method == 'isDeviceOwner') return true;
      return null;
    });

    final bridge = MdmBridge();
    expect(await bridge.isDeviceOwner(), isTrue);
  });
}
