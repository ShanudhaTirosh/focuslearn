import 'package:flutter/material.dart';

class ConsentScreen extends StatefulWidget {
  const ConsentScreen({super.key, required this.onAccepted});

  final VoidCallback onAccepted;

  @override
  State<ConsentScreen> createState() => _ConsentScreenState();
}

class _ConsentScreenState extends State<ConsentScreen> {
  bool _schoolConfirmed = false;
  bool _guardianConfirmed = false;

  @override
  Widget build(BuildContext context) {
    final canProceed = _schoolConfirmed && _guardianConfirmed;
    return Scaffold(
      appBar: AppBar(title: const Text('School Device Enrollment & Consent')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Text(
            'FocusLearn Managed-Device Mode',
            style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 12),
          const Text(
            'This is a school-owned device managed by your school IT administrator. '
            'When enrolled, the following data is monitored and reported to authorized school admins and your registered guardian:\n\n'
            '• Device online status, battery, location, and current foreground app\n'
            '• App usage totals, install/uninstall events, and policy violations\n'
            '• School-managed notifications and email alert previews\n\n'
            'A persistent notification will always remain visible while management is active.',
          ),
          const SizedBox(height: 20),
          CheckboxListTile(
            value: _schoolConfirmed,
            onChanged: (v) => setState(() => _schoolConfirmed = v ?? false),
            title: const Text('School representative authorized this device enrollment'),
          ),
          CheckboxListTile(
            value: _guardianConfirmed,
            onChanged: (v) => setState(() => _guardianConfirmed = v ?? false),
            title: const Text('Parent / guardian reviewed and accepted the monitoring scope'),
          ),
          const SizedBox(height: 24),
          FilledButton(
            onPressed: canProceed ? widget.onAccepted : null,
            child: const Text('Accept & Activate Managed Mode'),
          ),
        ],
      ),
    );
  }
}
