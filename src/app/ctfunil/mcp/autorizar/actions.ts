"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/quiz/admin-guard";
import { createAdminClient } from "@/lib/supabase/server";
import { hashToken } from "@/lib/mcp/auth";
import type { Scope } from "@/lib/mcp/catalog";
import { authorizeResult, makeSecret, mcpResource, oauthOrigin, parseAuthorization } from "@/lib/mcp/oauth";

export async function authorizeChatGpt(serialized: string, form: FormData) {
  const currentOrigin = oauthOrigin((await headers()).get("host"));
  if (!currentOrigin) notFound();
  const auth = await requireAdmin();
  if (!auth.ok) redirect("/admin/login?next=" + encodeURIComponent("/ctfunil/mcp/autorizar?" + serialized));
  const req = parseAuthorization(currentOrigin, new URLSearchParams(serialized));
  if (!req) notFound();
  if (req.error) redirect(authorizeResult(currentOrigin, req, { error: req.error }));
  if (form.get("decision") !== "allow") redirect(authorizeResult(currentOrigin, req, { error: "access_denied" }));
  const approved = [...new Set(form.getAll("scope"))].filter((scope): scope is Scope =>
    typeof scope === "string" && req.scopes.includes(scope as Scope));
  if (!approved.length) redirect(authorizeResult(currentOrigin, req, { error: "access_denied" }));
  const db = createAdminClient();
  await db.from("ctfunil_mcp_oauth_codes").delete().lt("expires_at", new Date().toISOString()).eq("owner_id", auth.user.id);
  const code = makeSecret();
  const { error } = await db.from("ctfunil_mcp_oauth_codes").insert({
    code_hash: hashToken(code), owner_id: auth.user.id, client_id: req.clientId,
    redirect_uri: req.redirectUri, challenge: req.challenge, scopes: approved,
    resource: mcpResource(currentOrigin), expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
  });
  if (error) redirect(authorizeResult(currentOrigin, req, { error: "server_error" }));
  redirect(authorizeResult(currentOrigin, req, { code }));
}
