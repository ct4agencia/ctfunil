import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { mcpResource, oauthChallenge, oauthOrigin } from "@/lib/mcp/oauth";
import { authenticateMcp } from "@/lib/mcp/auth";
import { createMcpServer } from "@/lib/mcp/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const origin = oauthOrigin(request.headers.get("host"));
  if (!origin) return new Response(null, { status: 404, headers });
  if (request.headers.has("origin")) return new Response(null, { status: 403, headers });
  try {
    const credential = await authenticateMcp(request.headers.get("authorization"), mcpResource(origin));
    if (!credential) return unauthorized(origin);
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
    const server = createMcpServer(credential);
    await server.connect(transport);
    try {
      const response = await transport.handleRequest(request);
      response.headers.set("Cache-Control", "no-store");
      return response;
    } finally {
      await server.close();
    }
  } catch {
    return Response.json({ error: "MCP indisponível no momento." }, { status: 503, headers });
  }
}

function unauthorized(origin: string) {
  return Response.json({ error: "Credencial MCP ausente, inválida ou expirada." },
    { status: 401, headers: { ...headers, "WWW-Authenticate": oauthChallenge(origin) } });
}

export function GET(request: Request) {
  const origin = oauthOrigin(request.headers.get("host"));
  if (!origin) return new Response(null, { status: 404, headers });
  if (!request.headers.has("authorization")) return unauthorized(origin);
  return new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } });
}
export function DELETE(request: Request) { return GET(request); }
