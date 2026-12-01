import 'dart:async';
import 'package:flutter/material.dart';
import '../mdm/mdm_bridge.dart';

class StudentHomeScreen extends StatefulWidget {
  const StudentHomeScreen({super.key, required this.bridge});

  final MdmBridge bridge;

  @override
  State<StudentHomeScreen> createState() => _StudentHomeScreenState();
}

class _StudentHomeScreenState extends State<StudentHomeScreen> {
  bool _isDeviceOwner = false;
  int _focusSecondsRemaining = 25 * 60;
  Timer? _timer;
  final _packageCtrl = TextEditingController();
  final _reasonCtrl = TextEditingController();
  String _statusNote = '';

  @override
  void initState() {
    super.initState();
    _initMdm();
  }

  Future<void> _initMdm() async {
    final owner = await widget.bridge.isDeviceOwner();
    await widget.bridge.startManagedService();
    if (!mounted) return;
    setState(() => _isDeviceOwner = owner);
  }

  void _toggleFocusTimer() {
    if (_timer != null) {
      _timer?.cancel();
      _timer = null;
      setState(() {});
      return;
    }
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (_focusSecondsRemaining <= 1) {
        t.cancel();
        _timer = null;
      } else {
        setState(() => _focusSecondsRemaining--);
      }
    });
    setState(() {});
  }

  @override
  void dispose() {
    _timer?.cancel();
    _packageCtrl.dispose();
    _reasonCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final mins = (_focusSecondsRemaining ~/ 60).toString().padLeft(2, '0');
    final secs = (_focusSecondsRemaining % 60).toString().padLeft(2, '0');

    return Scaffold(
      appBar: AppBar(title: const Text('FocusLearn Student')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            color: _isDeviceOwner ? Colors.green.shade900 : Colors.orange.shade900,
            child: ListTile(
              leading: const Icon(Icons.verified_user),
              title: Text(
                _isDeviceOwner
                    ? 'Managed-Device Mode Active'
                    : 'Standard Mode (Device Owner Not Provisioned)',
              ),
              subtitle: const Text(
                'School MDM policies, usage reporting, and managed alerts are active.',
              ),
            ),
          ),
          const SizedBox(height: 16),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                children: [
                  const Text('Study Focus Timer', style: TextStyle(fontSize: 16)),
                  const SizedBox(height: 8),
                  Text('$mins:$secs', style: const TextStyle(fontSize: 44, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 12),
                  FilledButton(
                    onPressed: _toggleFocusTimer,
                    child: Text(_timer == null ? 'Start 25m Focus' : 'Pause'),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Request Temporary App Exception', style: TextStyle(fontWeight: FontWeight.bold)),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _packageCtrl,
                    decoration: const InputDecoration(labelText: 'App package (e.g. com.google.android.calculator)'),
                  ),
                  TextField(
                    controller: _reasonCtrl,
                    decoration: const InputDecoration(labelText: 'Reason (e.g. Math homework for 1 hour)'),
                  ),
                  const SizedBox(height: 12),
                  ElevatedButton(
                    onPressed: () {
                      setState(() {
                        _statusNote = 'Exception request queued for ${_packageCtrl.text.trim()}.';
                      });
                    },
                    child: const Text('Submit Request to Teacher'),
                  ),
                  if (_statusNote.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Text(_statusNote),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
