import 'package:flutter/material.dart';
import 'mdm/mdm_bridge.dart';
import 'screens/consent_screen.dart';
import 'screens/student_home_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const FocusLearnApp());
}

class FocusLearnApp extends StatefulWidget {
  const FocusLearnApp({super.key});

  @override
  State<FocusLearnApp> createState() => _FocusLearnAppState();
}

class _FocusLearnAppState extends State<FocusLearnApp> {
  final MdmBridge _bridge = MdmBridge();
  bool _consentAccepted = false;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'FocusLearn Student',
      theme: ThemeData.dark(useMaterial3: true),
      home: _consentAccepted
          ? StudentHomeScreen(bridge: _bridge)
          : ConsentScreen(
              onAccepted: () => setState(() => _consentAccepted = true),
            ),
    );
  }
}
