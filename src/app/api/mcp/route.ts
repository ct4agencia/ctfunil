import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { isOfficialWorkspaceHost } from "@/lib/workspace-preview";
import { authenticateMcp } from "@/lib/mcp/auth";
import { createMcpServer } from "@/lib/mcp/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!isOfficialWorkspaceHost(request.headers.get("host"))) return new Response(null, { status: 404, headers });
  if (request.headers.has("origin")) return new Response(null, { status: 403, headers });
  try {
    const credential = await authenticateMcp(request.headers.get("authorization"));
    if (!credential) return Response.json({ error: "Credencial MCP ausente, inválida ou expirada." },
      { status: 401, headers: { ...headers, "WWW-Authenticate": 'Bearer realm="CTFunil"' } });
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

export function GET() { return new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } }); }
export function DELETE() { return GET(); }
