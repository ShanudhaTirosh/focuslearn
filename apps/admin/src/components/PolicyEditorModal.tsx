import React, { useState } from "react";

export interface PolicyDraft {
  filter_mode: "allowlist" | "blocklist";
  packages_csv: string;
  blocked_domains_csv: string;
  daily_screen_limit_minutes: number;
  camera_disabled: boolean;
  usb_file_transfer_disabled: boolean;
  kiosk_mode_enabled: boolean;
}

export function PolicyEditorModal({
  deviceName,
  currentVersion,
  onClose,
  onSave,
}: {
  deviceName: string;
  currentVersion: number;
  onClose: () => void;
  onSave: (draft: PolicyDraft) => void;
}) {
  const [draft, setDraft] = useState<PolicyDraft>({
    filter_mode: "blocklist",
    packages_csv: "com.zhiliaoapp.musically,com.instagram.android",
    blocked_domains_csv: "tiktok.com,instagram.com",
    daily_screen_limit_minutes: 240,
    camera_disabled: false,
    usb_file_transfer_disabled: true,
    kiosk_mode_enabled: false,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        background: "oklch(0% 0 0 / 0.65)",
        display: "grid",
        placeItems: "center",
        padding: 16,
        zIndex: 50,
      }}
    >
      <div className="panel" style={{ width: "100%", maxWidth: 520, padding: 20 }}>
        <h2 style={{ margin: "0 0 4px", fontSize: 16 }}>
          Edit Policy — {deviceName} (v{currentVersion} → v{currentVersion + 1})
        </h2>
        <p style={{ margin: "0 0 16px", fontSize: 12, color: "var(--color-ink-2)" }}>
          Creates a new versioned override; previous versions remain available for rollback.
        </p>

        <div style={{ display: "grid", gap: 12, fontSize: 13 }}>
          <label>
            Filter Mode
            <select
              value={draft.filter_mode}
              onChange={(e) => setDraft({ ...draft, filter_mode: e.target.value as "allowlist" | "blocklist" })}
              style={{ width: "100%", marginTop: 4, padding: 8, borderRadius: 6, background: "var(--color-surface)", color: "var(--color-ink)", border: "1px solid var(--color-hairline)" }}
            >
              <option value="blocklist">Blocklist</option>
              <option value="allowlist">Allowlist</option>
            </select>
          </label>

          <label>
            App Packages (comma-separated)
            <input
              value={draft.packages_csv}
              onChange={(e) => setDraft({ ...draft, packages_csv: e.target.value })}
              style={{ width: "100%", marginTop: 4, padding: 8, borderRadius: 6, background: "var(--color-surface)", color: "var(--color-ink)", border: "1px solid var(--color-hairline)" }}
            />
          </label>

          <label>
            Blocked Domains (DNS filter)
            <input
              value={draft.blocked_domains_csv}
              onChange={(e) => setDraft({ ...draft, blocked_domains_csv: e.target.value })}
              style={{ width: "100%", marginTop: 4, padding: 8, borderRadius: 6, background: "var(--color-surface)", color: "var(--color-ink)", border: "1px solid var(--color-hairline)" }}
            />
          </label>

          <label>
            Daily Screen Time Limit (minutes)
            <input
              type="number"
              min={15}
              max={720}
              value={draft.daily_screen_limit_minutes}
              onChange={(e) => setDraft({ ...draft, daily_screen_limit_minutes: Number(e.target.value) })}
              style={{ width: "100%", marginTop: 4, padding: 8, borderRadius: 6, background: "var(--color-surface)", color: "var(--color-ink)", border: "1px solid var(--color-hairline)" }}
            />
          </label>

          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={draft.camera_disabled}
              onChange={(e) => setDraft({ ...draft, camera_disabled: e.target.checked })}
            />
            Disable Camera
          </label>

          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={draft.usb_file_transfer_disabled}
              onChange={(e) => setDraft({ ...draft, usb_file_transfer_disabled: e.target.checked })}
            />
            Block USB File Transfer
          </label>

          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={draft.kiosk_mode_enabled}
              onChange={(e) => setDraft({ ...draft, kiosk_mode_enabled: e.target.checked })}
            />
            Enable Exam Kiosk (Lock Task Mode)
          </label>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={() => onSave(draft)}>Save &amp; Push Policy</button>
        </div>
      </div>
    </div>
  );
}
