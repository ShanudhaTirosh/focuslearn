import { describe, expect, it } from "vitest";
import { exportDevicesCsv, type ManagedDevice } from "./App";

describe("exportDevicesCsv", () => {
  it("formats fleet rows safely for CSV export", () => {
    const sample: ManagedDevice[] = [
      {
        id: "dev-1",
        device_name: 'Tab "A"',
        student_name: "Kasun",
        class_name: "12A",
        enrollment_status: "enrolled",
        is_device_owner: true,
        battery_pct: 90,
        foreground_app: "com.focuslearn.student",
        last_seen_at: null,
        active_policy_version: 2,
        last_synced_policy_version: 2,
      },
    ];
    const csv = exportDevicesCsv(sample);
    expect(csv).toContain('"Tab ""A"""');
    expect(csv).toContain("2/2");
  });
});
