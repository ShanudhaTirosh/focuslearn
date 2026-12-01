import React, { useMemo, useState } from "react";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import { UsageChart } from "./components/UsageChart";
import { PolicyEditorModal, type PolicyDraft } from "./components/PolicyEditorModal";
import { AuditLogPanel, type AuditEntry } from "./components/AuditLogPanel";

export interface ManagedDevice {
  id: string;
  device_name: string;
  student_name: string;
  class_name: string;
  enrollment_status: "enrolled" | "pending" | "suspended" | "revoked" | "wiped";
  is_device_owner: boolean;
  battery_pct: number | null;
  foreground_app: string | null;
  last_seen_at: string | null;
  active_policy_version: number;
  last_synced_policy_version: number;
}

type CommandType = "lock" | "unlock" | "reboot" | "sync_policy" | "enter_kiosk" | "exit_kiosk" | "wipe";

const SAMPLE_DEVICES: ManagedDevice[] = [
  {
    id: "d81a4e20-1111-4000-8000-000000000001",
    device_name: "Galaxy A14 — Grade 12A",
    student_name: "Kasun Perera",
    class_name: "12A Science",
    enrollment_status: "enrolled",
    is_device_owner: true,
    battery_pct: 84,
    foreground_app: "com.focuslearn.student",
    last_seen_at: new Date().toISOString(),
    active_policy_version: 4,
    last_synced_policy_version: 4,
  },
  {
    id: "d81a4e20-2222-4000-8000-000000000002",
    device_name: "Redmi 12C — Grade 12A",
    student_name: "Nethmi Silva",
    class_name: "12A Science",
    enrollment_status: "enrolled",
    is_device_owner: true,
    battery_pct: 37,
    foreground_app: "com.android.chrome",
    last_seen_at: new Date(Date.now() - 18 * 60_000).toISOString(),
    active_policy_version: 4,
    last_synced_policy_version: 3,
  },
];

export function exportDevicesCsv(devices: ManagedDevice[]): string {
  const header = "id,device_name,student_name,class_name,status,device_owner,battery_pct,foreground_app,policy_version";
  const rows = devices.map((d) =>
    [
      d.id,
      `"${d.device_name.replace(/"/g, '""')}"`,
      `"${d.student_name.replace(/"/g, '""')}"`,
      `"${d.class_name.replace(/"/g, '""')}"`,
      d.enrollment_status,
      d.is_device_owner,
      d.battery_pct ?? "",
      d.foreground_app ?? "",
      `${d.last_synced_policy_version}/${d.active_policy_version}`,
    ].join(","),
  );
  return [header, ...rows].join("\n");
}

export function App() {
  const [devices, setDevices] = useState<ManagedDevice[]>(SAMPLE_DEVICES);
  const [filterClass, setFilterClass] = useState<string>("all");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [editingDevice, setEditingDevice] = useState<ManagedDevice | null>(null);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);

  const filtered = useMemo(
    () => (filterClass === "all" ? devices : devices.filter((d) => d.class_name === filterClass)),
    [devices, filterClass],
  );

  const classes = useMemo(() => Array.from(new Set(devices.map((d) => d.class_name))), [devices]);

  const chartData = useMemo(
    () => filtered.map((d, idx) => ({ label: d.student_name.split(" ")[0], minutes: 95 + idx * 45 })),
    [filtered],
  );

  function recordAudit(action: string, targetId: string) {
    setAuditEntries((prev) => [
      {
        id: crypto.randomUUID(),
        action,
        actor_role: "it_admin",
        target_id: targetId,
        created_at: new Date().toISOString(),
      },
      ...prev.slice(0, 19),
    ]);
  }

  async function dispatchCommand(device: ManagedDevice, cmd: CommandType) {
    let wipePhrase: string | undefined;
    if (cmd === "wipe") {
      const expected = `CONFIRM_WIPE_${device.id.slice(0, 8)}`;
      const typed = window.prompt(`Type ${expected} to remotely wipe ${device.device_name}:`);
      if (typed !== expected) {
        setStatusMessage("Wipe cancelled: confirmation phrase did not match.");
        return;
      }
      wipePhrase = typed;
    }

    if (supabase) {
      const { error } = await supabase.functions.invoke("mdm-command", {
        body: { device_id: device.id, command_type: cmd, wipe_confirm_phrase: wipePhrase },
      });
      if (error) {
        setStatusMessage(`Command failed: ${error.message}`);
        return;
      }
    }

    recordAudit(`device.command.${cmd}`, device.id);
    setStatusMessage(`Queued '${cmd}' for ${device.device_name} (${device.student_name}).`);
  }

  function handleSavePolicy(draft: PolicyDraft) {
    if (!editingDevice) return;
    setDevices((prev) =>
      prev.map((d) =>
        d.id === editingDevice.id ? { ...d, active_policy_version: d.active_policy_version + 1 } : d,
      ),
    );
    recordAudit(`policy.override.v${editingDevice.active_policy_version + 1}`, editingDevice.id);
    setStatusMessage(
      `Saved policy v${editingDevice.active_policy_version + 1} (${draft.filter_mode}, ${draft.daily_screen_limit_minutes}m limit) for ${editingDevice.student_name}.`,
    );
    setEditingDevice(null);
  }

  function handleExportCsv() {
    const csv = exportDevicesCsv(filtered);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `focuslearn-fleet-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div style={{ maxWidth: 1120, margin: "0 auto", padding: "32px 24px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>FocusLearn School MDM</h1>
          <p style={{ margin: "4px 0 0", color: "var(--color-ink-2)", fontSize: 13 }}>
            Device Owner fleet control, per-student policies &amp; compliance audit
            {!isSupabaseConfigured && " · Offline Preview Mode (set VITE_SUPABASE_URL to connect)"}
          </p>
        </div>
        <div className="no-print" style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <select
            aria-label="Filter by class"
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            style={{
              height: 36,
              padding: "0 12px",
              borderRadius: 8,
              background: "var(--color-surface)",
              color: "var(--color-ink)",
              border: "1px solid var(--color-hairline)",
            }}
          >
            <option value="all">All Classes</option>
            {classes.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button className="btn" onClick={handleExportCsv}>Export CSV</button>
          <button className="btn" onClick={() => window.print()}>Print / PDF</button>
        </div>
      </header>

      {statusMessage && (
        <div className="panel" style={{ padding: "12px 16px", marginBottom: 16, fontSize: 13 }}>
          {statusMessage}
        </div>
      )}

      <UsageChart data={chartData} />

      <section className="panel" style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid var(--color-hairline)", color: "var(--color-ink-2)" }}>
              <th style={{ padding: "12px 16px" }}>Student / Device</th>
              <th style={{ padding: "12px 16px" }}>Class</th>
              <th style={{ padding: "12px 16px" }}>Battery</th>
              <th style={{ padding: "12px 16px" }}>Foreground App</th>
              <th style={{ padding: "12px 16px" }}>Policy Sync</th>
              <th className="no-print" style={{ padding: "12px 16px" }}>Remote Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((d) => (
              <tr key={d.id} style={{ borderBottom: "1px solid var(--color-hairline)" }}>
                <td style={{ padding: "12px 16px" }}>
                  <div style={{ fontWeight: 500 }}>{d.student_name}</div>
                  <div style={{ color: "var(--color-ink-3)", fontSize: 12 }}>{d.device_name}</div>
                </td>
                <td style={{ padding: "12px 16px" }}>{d.class_name}</td>
                <td style={{ padding: "12px 16px" }}>{d.battery_pct ?? "--"}%</td>
                <td style={{ padding: "12px 16px", fontFamily: "monospace", fontSize: 12 }}>
                  {d.foreground_app ?? "unknown"}
                </td>
                <td style={{ padding: "12px 16px" }}>
                  v{d.last_synced_policy_version} / v{d.active_policy_version}
                </td>
                <td className="no-print" style={{ padding: "12px 16px", display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button className="btn btn-primary" onClick={() => dispatchCommand(d, "lock")}>Lock</button>
                  <button className="btn" onClick={() => setEditingDevice(d)}>Policy</button>
                  <button className="btn" onClick={() => dispatchCommand(d, "enter_kiosk")}>Exam Kiosk</button>
                  <button className="btn btn-danger" onClick={() => dispatchCommand(d, "wipe")}>Wipe</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <AuditLogPanel entries={auditEntries} />

      {editingDevice && (
        <PolicyEditorModal
          deviceName={editingDevice.device_name}
          currentVersion={editingDevice.active_policy_version}
          onClose={() => setEditingDevice(null)}
          onSave={handleSavePolicy}
        />
      )}
    </div>
  );
}
