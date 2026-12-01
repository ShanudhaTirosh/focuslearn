import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

export type AppRole = "student" | "guardian" | "teacher" | "it_admin" | "super_admin";

export interface AuthContext {
  userId: string;
  role: AppRole;
  adminClient: SupabaseClient;
}

export async function requireAuth(
  req: Request,
  allowedRoles?: AppRole[],
): Promise<AuthContext> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw new HttpError(401, "Missing or invalid Authorization header");
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    throw new HttpError(500, "Server environment misconfigured");
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) {
    throw new HttpError(401, "Invalid or expired token");
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);
  const { data: profile, error: profErr } = await adminClient
    .from("profiles")
    .select("role")
    .eq("user_id", userData.user.id)
    .single();

  if (profErr || !profile) {
    throw new HttpError(403, "User profile not found");
  }

  const role = profile.role as AppRole;
  if (allowedRoles && !allowedRoles.includes(role)) {
    throw new HttpError(403, "Insufficient permissions");
  }

  return { userId: userData.user.id, role, adminClient };
}

export async function writeAuditLog(
  adminClient: SupabaseClient,
  entry: {
    actorId: string;
    actorRole: AppRole;
    action: string;
    targetType: string;
    targetId: string;
    beforeJson?: unknown;
    afterJson?: unknown;
    requestId?: string;
  },
): Promise<void> {
  await adminClient.from("audit_logs").insert({
    actor_id: entry.actorId,
    actor_role: entry.actorRole,
    action: entry.action,
    target_type: entry.targetType,
    target_id: entry.targetId,
    before_json: entry.beforeJson ?? null,
    after_json: entry.afterJson ?? null,
    request_id: entry.requestId ?? crypto.randomUUID(),
  });
}

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
