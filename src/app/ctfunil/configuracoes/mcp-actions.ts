"use server";

import { randomBytes } from "node:crypto";
import { requireAdmin } from "@/lib/quiz/admin-guard";
import { createAdminClient } from "@/lib/supabase/server";
import { isReadOnlyWorkspace } from "@/lib/workspace-preview";
import { hashToken } from "@/lib/mcp/auth";
import { scopeLabels, type Scope } from "@/lib/mcp/catalog";

export type Credential = {
  id: string;
  name: string;
  scopes: Scope[];
  created_at: string;
  expires_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  oauth_refresh_expires_at: string | null;
};

export async function listMcpTokens(): Promise<Credential[] | null> {
  const auth = await requireAdmin();
  if (!auth.ok || isReadOnlyWorkspace()) return null;
  try {
    const { data, error } = await createAdminClient().from("ctfunil_mcp_tokens")
      .select("id,name,scopes,created_at,expires_at,last_used_at,revoked_at,oauth_refresh_expires_at")
      .eq("owner_id", auth.user.id).order("created_at", { ascending: false });
    return error ? null : data;
  } catch {
    return null;
  }
}

export async function issueMcpToken(name: string, scopes: Scope[], days: number) {
  const auth = await requireAdmin();
  if (!auth.ok || isReadOnlyWorkspace()) return { error: "Acesso administrativo necessário." };
  if (typeof name !== "string" || !name.trim() || name.trim().length > 80 ||
      !Array.isArray(scopes) || !scopes.length || scopes.some(scope => !Object.hasOwn(scopeLabels, scope)) ||
      ![7, 30, 90].includes(days)) return { error: "Confira o nome, as permissões e a validade." };
  const token = "ctfm_" + randomBytes(32).toString("base64url");
  const { error } = await createAdminClient().from("ctfunil_mcp_tokens").insert({
    owner_id: auth.user.id, name: name.trim(), scopes: [...new Set(scopes)], token_hash: hashToken(token),
    expires_at: new Date(Date.now() + days * 86_400_000).toISOString(),
  });
  return error ? { error: "Não foi possível gerar a credencial." } : { token };
}

export async function revokeMcpToken(id: string) {
  const auth = await requireAdmin();
  if (!auth.ok || isReadOnlyWorkspace()) return { error: "Acesso administrativo necessário." };
  const { error } = await createAdminClient().from("ctfunil_mcp_tokens")
    .update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("owner_id", auth.user.id).is("revoked_at", null);
  return error ? { error: "Não foi possível revogar a credencial." } : { ok: true };
}
