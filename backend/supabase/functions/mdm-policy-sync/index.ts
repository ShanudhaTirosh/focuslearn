import { HttpError, jsonResponse, requireAuth } from "../_shared/auth.ts";

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    const { userId, adminClient } = await requireAuth(req, ["student"]);
    const body = await req.json();
    const deviceId = String(body.device_id ?? "");
    if (!deviceId) {
      return jsonResponse({ error: "device_id is required" }, 400);
    }

    const { data: device, error: devErr } = await adminClient
      .from("devices")
      .select("id, student_id, policy_template_id, active_policy_version, enrollment_status")
      .eq("id", deviceId)
      .eq("student_id", userId)
      .single();

    if (devErr || !device) {
      return jsonResponse({ error: "Device not found for student" }, 404);
    }

    let baseConfig: Record<string, unknown> = {};
    if (device.policy_template_id) {
      const { data: tpl } = await adminClient
        .from("policy_templates")
        .select("config_json")
        .eq("id", device.policy_template_id)
        .single();
      if (tpl?.config_json) {
        baseConfig = tpl.config_json as Record<string, unknown>;
      }
    }

    const { data: override } = await adminClient
      .from("device_policy_overrides")
      .select("version, config_json")
      .eq("device_id", deviceId)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nowIso = new Date().toISOString();
    const { data: exceptions } = await adminClient
      .from("policy_exceptions")
      .select("id, package_name, expires_at")
      .eq("device_id", deviceId)
      .eq("status", "approved")
      .gt("expires_at", nowIso);

    const effectivePolicy = {
      ...baseConfig,
      ...(override?.config_json as Record<string, unknown> ?? {}),
      active_exceptions: exceptions ?? [],
      policy_version: override?.version ?? device.active_policy_version,
      synced_at: nowIso,
    };

    await adminClient
      .from("devices")
      .update({
        last_synced_policy_version: effectivePolicy.policy_version,
        last_seen_at: nowIso,
      })
      .eq("id", deviceId);

    return jsonResponse({
      enrollment_status: device.enrollment_status,
      policy: effectivePolicy,
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return jsonResponse({ error: err.message }, err.status);
    }
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
