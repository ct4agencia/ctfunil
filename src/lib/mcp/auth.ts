import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import type { Scope } from "./catalog";

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function authenticateMcp(header: string | null, resource: string) {
  const token = /^Bearer (ctfm_[a-zA-Z0-9_-]{43})$/i.exec(header ?? "")?.[1];
  if (!token) return null;
  const db = createAdminClient();
  const now = new Date().toISOString();
  const { data, error } = await db.from("ctfunil_mcp_tokens").select("id,owner_id,scopes,oauth_resource")
    .eq("token_hash", hashToken(token)).is("revoked_at", null).gt("expires_at", now).maybeSingle();
  if (error) throw error;
  if (!data || (data.oauth_resource && data.oauth_resource !== resource)) return null;
  const { data: owner, error: ownerError } = await db.auth.admin.getUserById(data.owner_id);
  const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
  if (ownerError || !adminEmail || owner.user?.email?.toLowerCase() !== adminEmail) return null;
  await db.from("ctfunil_mcp_tokens").update({ last_used_at: now }).eq("id", data.id);
  return { id: data.id as string, scopes: data.scopes as Scope[], oauth: Boolean(data.oauth_resource) };
}
