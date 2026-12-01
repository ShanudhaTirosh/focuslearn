import React from "react";

export interface AuditEntry {
  id: string;
  action: string;
  actor_role: string;
  target_id: string;
  created_at: string;
}

export function AuditLogPanel({ entries }: { entries: AuditEntry[] }) {
  return (
    <section className="panel" style={{ padding: 16, marginTop: 20 }}>
      <h2 style={{ margin: "0 0 12px", fontSize: 15, fontWeight: 600 }}>Admin Audit Log</h2>
      {entries.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: "var(--color-ink-3)" }}>
          No admin actions recorded in this session yet.
        </p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8, fontSize: 12 }}>
          {entries.map((e) => (
            <li
              key={e.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "8px 12px",
                borderRadius: 6,
                background: "var(--color-surface)",
                border: "1px solid var(--color-hairline)",
              }}
            >
              <span>
                <strong>{e.action}</strong> ({e.actor_role}) → <code>{e.target_id.slice(0, 8)}</code>
              </span>
              <span style={{ color: "var(--color-ink-3)" }}>{new Date(e.created_at).toLocaleTimeString()}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
