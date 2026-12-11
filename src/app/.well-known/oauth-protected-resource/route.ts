import { oauthOrigin, protectedResource } from "@/lib/mcp/oauth";

export function GET(request: Request) {
  const origin = oauthOrigin(request.headers.get("host"));
  if (!origin) return new Response(null, { status: 404 });
  return Response.json(protectedResource(origin), { headers: { "Cache-Control": "public, max-age=300" } });
}
