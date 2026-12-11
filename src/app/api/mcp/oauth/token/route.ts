import { createAdminClient } from "@/lib/supabase/server";
import { hashToken } from "@/lib/mcp/auth";
import { challengeFor, clientFromRequest, makeSecret, mcpResource, noStore, oauthError, oauthForm, oauthOrigin, validSecret } from "@/lib/mcp/oauth";

const accessLifetime = 3600;
const refreshLifetime = 90 * 24 * 3600 * 1000;

function newTokens() {
  const access = "ctfm_" + makeSecret();
  const refresh = "ctfr_" + makeSecret();
  return { access, refresh, columns: {
    token_hash: hashToken(access),
    expires_at: new Date(Date.now() + accessLifetime * 1000).toISOString(),
    oauth_refresh_hash: hashToken(refresh),
  } };
}

function tokenResponse(tokens: ReturnType<typeof newTokens>, scopes: string[]) {
  return Response.json({ access_token: tokens.access, token_type: "Bearer", expires_in: accessLifetime,
    refresh_token: tokens.refresh, scope: scopes.join(" ") }, { headers: noStore });
}

export async function POST(request: Request) {
  const origin = oauthOrigin(request.headers.get("host"));
  if (!origin) return oauthError("invalid_request", 404);
  try {
    const form = await oauthForm(request);
    if (!form) return oauthError("invalid_request");
    const client = clientFromRequest(origin, form, request.headers.get("authorization"));
    if (!client) return oauthError("invalid_client", 401);
    const resource = mcpResource(origin);
    const requestedResource = form.get("resource");
    if (requestedResource !== null && requestedResource !== resource) return oauthError("invalid_target");
    const db = createAdminClient();
    const now = new Date().toISOString();

    if (form.get("grant_type") === "authorization_code") {
      const code = form.get("code") ?? "";
      const verifier = form.get("code_verifier") ?? "";
      const redirectUri = form.get("redirect_uri") ?? "";
      if (!validSecret(code) || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) ||
          !client.redirectUris.includes(redirectUri)) return oauthError("invalid_grant");
      const { data, error } = await db.from("ctfunil_mcp_oauth_codes").delete()
        .eq("code_hash", hashToken(code)).eq("client_id", client.id).eq("resource", resource)
        .eq("redirect_uri", redirectUri).eq("challenge", challengeFor(verifier)).gt("expires_at", now)
        .select("owner_id,scopes").maybeSingle();
      if (error) return oauthError("server_error", 500);
      if (!data) return oauthError("invalid_grant");

      const tokens = newTokens();
      const { error: insertError } = await db.from("ctfunil_mcp_tokens").insert({
        ...tokens.columns, owner_id: data.owner_id, scopes: data.scopes, name: "ChatGPT · OAuth",
        oauth_client_id: client.id, oauth_resource: resource,
        oauth_refresh_expires_at: new Date(Date.now() + refreshLifetime).toISOString(),
      });
      return insertError ? oauthError("server_error", 500) : tokenResponse(tokens, data.scopes);
    }

    if (form.get("grant_type") === "refresh_token") {
      const refresh = form.get("refresh_token") ?? "";
      if (!/^ctfr_[A-Za-z0-9_-]{43}$/.test(refresh)) return oauthError("invalid_grant");
      const query = db.from("ctfunil_mcp_tokens").select("id,scopes")
        .eq("oauth_refresh_hash", hashToken(refresh)).eq("oauth_client_id", client.id)
        .eq("oauth_resource", resource).is("revoked_at", null).gt("oauth_refresh_expires_at", now);
      const { data, error } = await query.maybeSingle();
      if (error) return oauthError("server_error", 500);
      if (!data) return oauthError("invalid_grant");
      const requestedScope = form.get("scope");
      const scopes: string[] = requestedScope ? [...new Set(requestedScope.split(/ +/).filter(Boolean))] : data.scopes;
      if (!scopes.length || scopes.some(scope => !data.scopes.includes(scope))) return oauthError("invalid_scope");
      const tokens = newTokens();
      const { data: updated, error: updateError } = await db.from("ctfunil_mcp_tokens")
        .update({ ...tokens.columns, scopes })
        .eq("id", data.id).eq("oauth_refresh_hash", hashToken(refresh)).is("revoked_at", null)
        .gt("oauth_refresh_expires_at", now).select("id").maybeSingle();
      if (updateError) return oauthError("server_error", 500);
      return updated ? tokenResponse(tokens, scopes) : oauthError("invalid_grant");
    }
    return oauthError("unsupported_grant_type");
  } catch {
    return oauthError("server_error", 500);
  }
}
