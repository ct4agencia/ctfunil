import { createAdminClient } from "@/lib/supabase/server";
import { hashToken } from "@/lib/mcp/auth";
import { clientFromRequest, mcpResource, noStore, oauthError, oauthForm, oauthOrigin } from "@/lib/mcp/oauth";

export async function POST(request: Request) {
  const origin = oauthOrigin(request.headers.get("host"));
  if (!origin) return oauthError("invalid_request", 404);
  try {
    const form = await oauthForm(request);
    if (!form) return oauthError("invalid_request");
    const client = clientFromRequest(origin, form, request.headers.get("authorization"));
    if (!client) return oauthError("invalid_client", 401);
    const token = form.get("token") ?? "";
    if (!token) return oauthError("invalid_request");
    if (/^ctf[mr]_[a-zA-Z0-9_-]{43}$/.test(token)) {
      const column = token.startsWith("ctfm_") ? "token_hash" : "oauth_refresh_hash";
      const { error } = await createAdminClient().from("ctfunil_mcp_tokens")
        .update({ revoked_at: new Date().toISOString() }).eq(column, hashToken(token))
        .eq("oauth_client_id", client.id).eq("oauth_resource", mcpResource(origin)).is("revoked_at", null);
      if (error) return oauthError("server_error", 500);
    }
    return new Response(null, { status: 200, headers: noStore });
  } catch {
    return oauthError("server_error", 500);
  }
}
