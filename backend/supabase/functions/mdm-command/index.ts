import { HttpError, jsonResponse, requireAuth, writeAuditLog } from "../_shared/auth.ts";

const VALID_COMMANDS = new Set([
  "lock",
  "unlock",
  "reboot",
  "wipe",
  "locate",
  "sync_policy",
  "enter_kiosk",
  "exit_kiosk",
]);

async function sendFcmDataMessage(
  fcmToken: string,
  data: Record<string, string>,
): Promise<{ sent: boolean; error?: string }> {
  const fcmEndpoint = Deno.env.get("FCM_HTTP_V1_ENDPOINT");
  const fcmBearer = Deno.env.get("FCM_ACCESS_TOKEN");
  if (!fcmEndpoint || !fcmBearer) {
    return { sent: false, error: "FCM credentials not configured; command queued for poll" };
  }

  const res = await fetch(fcmEndpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${fcmBearer}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: {
        token: fcmToken,
        android: { priority: "HIGH" },
        data,
      },
    }),
  });

  if (!res.ok) {
    return { sent: false, error: `FCM HTTP ${res.status}` };
  }
  return { sent: true };
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    const { userId, role, adminClient } = await requireAuth(req, [
      "teacher",
      "it_admin",
      "super_admin",
    ]);

    const body = await req.json();
    const deviceId = String(body.device_id ?? "");
    const commandType = String(body.command_type ?? "");
    const payloadJson = typeof body.payload_json === "object" && body.payload_json !== null
      ? body.payload_json
      : {};

    if (!deviceId || !VALID_COMMANDS.has(commandType)) {
      return jsonResponse({ error: "Invalid device_id or command_type" }, 400);
    }

    // High-risk commands require IT Admin / Super Admin + explicit confirmation for wipe
    if (commandType === "wipe") {
      if (role === "teacher") {
        return jsonResponse({ error: "Teachers cannot issue wipe commands" }, 403);
      }
      const expected = `CONFIRM_WIPE_${deviceId.slice(0, 8)}`;
      if (body.wipe_confirm_phrase !== expected) {
        return jsonResponse({ error: "Wipe confirmation phrase mismatch" }, 400);
      }
    }

    const { data: device, error: devErr } = await adminClient
      .from("devices")
      .select("id, fcm_token, enrollment_status")
      .eq("id", deviceId)
      .single();

    if (devErr || !device) {
      return jsonResponse({ error: "Device not found" }, 404);
    }
    if (device.enrollment_status !== "enrolled") {
      return jsonResponse({ error: "Device is not actively enrolled" }, 409);
    }

    const { data: cmd, error: cmdErr } = await adminClient
      .from("device_commands")
      .insert({
        device_id: deviceId,
        issued_by: userId,
        command_type: commandType,
        payload_json: payloadJson,
        status: "queued",
      })
      .select()
      .single();

    if (cmdErr || !cmd) {
      return jsonResponse({ error: "Failed to queue command" }, 500);
    }

    let pushResult = { sent: false, error: "No FCM token registered" as string | undefined };
    if (device.fcm_token) {
      pushResult = await sendFcmDataMessage(device.fcm_token, {
        type: "mdm_command",
        command_id: cmd.id,
        command_type: commandType,
        payload: JSON.stringify(payloadJson),
      });
      if (pushResult.sent) {
        await adminClient
          .from("device_commands")
          .update({ status: "sent" })
          .eq("id", cmd.id);
      }
    }

    await writeAuditLog(adminClient, {
      actorId: userId,
      actorRole: role,
      action: `device.command.${commandType}`,
      targetType: "device",
      targetId: deviceId,
      afterJson: { command_id: cmd.id, push_sent: pushResult.sent },
    });

    return jsonResponse({
      command: cmd,
      push: pushResult,
    }, 201);
  } catch (err) {
    if (err instanceof HttpError) {
      return jsonResponse({ error: err.message }, err.status);
    }
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
