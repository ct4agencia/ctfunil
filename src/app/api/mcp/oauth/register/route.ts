import { limitedBody, noStore, oauthError, oauthOrigin, registerClient } from "@/lib/mcp/oauth";

export async function POST(request: Request) {
  const origin = oauthOrigin(request.headers.get("host"));
  if (!origin) return oauthError("invalid_request", 404);
  try {
    const raw = await limitedBody(request, 8192);
    if (!raw) return oauthError("invalid_client_metadata");
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return oauthError("invalid_client_metadata");
    const result = registerClient(origin, data.redirect_uris, data.token_endpoint_auth_method);
    if (!result) return oauthError("invalid_client_metadata");
    return Response.json(result, { status: 201, headers: noStore });
  } catch {
    return oauthError("invalid_client_metadata");
  }
}
