import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isOfficialWorkspaceHost } from "@/lib/workspace-preview";
import { scopeLabels, type Scope } from "./catalog";

const stableCallback = "https://chatgpt.com/connector_platform_oauth_redirect";
const callbackPattern = /^https:\/\/chatgpt\.com\/connector\/oauth\/[a-zA-Z0-9_-]{1,160}$/;
const requestToken = /^[a-zA-Z0-9_-]{43}$/;
export const scopes = Object.keys(scopeLabels) as Scope[];
export const noStore = { "Cache-Control": "no-store", Pragma: "no-cache" };
export const makeSecret = () => randomBytes(32).toString("base64url");

export function oauthOrigin(host: string | null) {
  return host && isOfficialWorkspaceHost(host) && /^[a-z0-9.-]+$/.test(host) ? `https://${host}` : null;
}

export function mcpResource(origin: string) {
  return `${origin}/api/mcp`;
}

export function protectedResource(origin: string) {
  return {
    resource: mcpResource(origin),
    authorization_servers: [origin],
    scopes_supported: scopes,
    bearer_methods_supported: ["header"],
    resource_name: "CTFunil",
  };
}

export function oauthChallenge(origin: string) {
  return `Bearer realm="CTFunil", resource_metadata="${origin}/.well-known/oauth-protected-resource/api/mcp"`;
}

export function authMetadata(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/ctfunil/mcp/autorizar`,
    token_endpoint: `${origin}/api/mcp/oauth/token`,
    registration_endpoint: `${origin}/api/mcp/oauth/register`,
    revocation_endpoint: `${origin}/api/mcp/oauth/revoke`,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
    revocation_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: scopes,
    authorization_response_iss_parameter_supported: true,
  };
}

type ClientMethod = "none" | "client_secret_post" | "client_secret_basic";
const clientMethods = new Set<string>(["none", "client_secret_post", "client_secret_basic"]);
type ClientRegistration = { redirectUris: string[]; method: ClientMethod };

function sign(value: string, purpose: string) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("A autenticação MCP está indisponível.");
  return createHmac("sha256", key).update(`ctfunil-mcp:${purpose}:${value}`).digest("base64url");
}

function equal(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function validRegistration(value: unknown): value is ClientRegistration {
  if (!value || typeof value !== "object") return false;
  const { redirectUris, method } = value as ClientRegistration;
  return typeof method === "string" && clientMethods.has(method) &&
    Array.isArray(redirectUris) && redirectUris.length > 0 && redirectUris.length <= 4 &&
    redirectUris.every(uri => typeof uri === "string" && (uri === stableCallback || callbackPattern.test(uri)));
}

export function registerClient(origin: string, redirectUris: unknown, method: unknown) {
  const registration = { redirectUris, method: method ?? "client_secret_basic" };
  if (!validRegistration(registration)) return null;
  const payload = Buffer.from(JSON.stringify({ ...registration, nonce: makeSecret() })).toString("base64url");
  const clientId = `ctgpt.${payload}.${sign(`${origin}:${payload}`, "client")}`;
  return {
    client_id: clientId,
    client_name: "ChatGPT",
    redirect_uris: registration.redirectUris,
    token_endpoint_auth_method: registration.method,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    ...(registration.method === "none" ? {} : {
      client_secret: sign(clientId, "secret"),
      client_secret_expires_at: 0,
    }),
  };
}

export function getClient(origin: string, clientId: string): ClientRegistration | null {
  const value = /^ctgpt\.([\w-]{1,2048})\.([\w-]{43})$/.exec(clientId);
  if (!value || !equal(value[2], sign(`${origin}:${value[1]}`, "client"))) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(value[1], "base64url").toString("utf8"));
    return validRegistration(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function clientFromRequest(origin: string, form: URLSearchParams, auth: string | null) {
  let id = form.get("client_id") ?? "";
  let secret = form.get("client_secret") ?? "";
  let method = secret ? "client_secret_post" : "none";
  if (auth) {
    if (form.has("client_secret") || !/^Basic [a-zA-Z0-9+/=]{1,4096}$/i.test(auth)) return null;
    try {
      const userInfo = Buffer.from(auth.slice(6), "base64").toString("utf8");
      const colon = userInfo.indexOf(":");
      if (colon < 1) return null;
      const basicId = decodeURIComponent(userInfo.slice(0, colon).replaceAll("+", " "));
      if (id && id !== basicId) return null;
      id = basicId;
      secret = decodeURIComponent(userInfo.slice(colon + 1).replaceAll("+", " "));
      method = "client_secret_basic";
    } catch {
      return null;
    }
  }
  const client = getClient(origin, id);
  if (!client || client.method !== method) return null;
  if (method !== "none" && !equal(secret, sign(id, "secret"))) return null;
  return { id, ...client };
}

export async function limitedBody(request: Request, limit: number) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let content = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return content + decoder.decode();
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        return null;
      }
      content += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export async function oauthForm(request: Request) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/x-www-form-urlencoded")) return null;
  const raw = await limitedBody(request, 16384);
  if (raw === null) return null;
  const form = new URLSearchParams(raw);
  if ([...form.keys()].some(key => form.getAll(key).length > 1)) return null;
  return form;
}

export function oauthError(error: string, status = 400) {
  return Response.json({ error }, { status, headers: noStore });
}

export function validSecret(value: string) {
  return requestToken.test(value);
}

export function challengeFor(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64url");
}

export type AuthRequest = {
  clientId: string;
  redirectUri: string;
  challenge: string;
  state: string;
  scopes: Scope[];
  scopeRequested: boolean;
  error?: string;
};

export function parseAuthorization(origin: string, params: URLSearchParams): AuthRequest | null {
  if ([...params.keys()].some(key => params.getAll(key).length > 1)) return null;
  const clientId = params.get("client_id") ?? "";
  const redirectUri = params.get("redirect_uri") ?? "";
  const client = getClient(origin, clientId);
  if (!client?.redirectUris.includes(redirectUri)) return null;
  const state = params.get("state") ?? "";
  if (state.length > 2048) return null;
  const challenge = params.get("code_challenge") ?? "";
  const requested = [...new Set((params.get("scope") ?? "").split(/ +/).filter(Boolean))];
  const validScopes = requested.every(scope => Object.hasOwn(scopeLabels, scope));
  const resource = params.get("resource");
  let error: string | undefined;
  if (params.get("response_type") !== "code") error = "unsupported_response_type";
  else if (!validSecret(challenge) || params.get("code_challenge_method") !== "S256") error = "invalid_request";
  else if (resource && resource !== mcpResource(origin)) error = "invalid_target";
  else if (!validScopes) error = "invalid_scope";
  return { clientId, redirectUri, challenge, state, scopes: requested.length ? requested as Scope[] : scopes,
    scopeRequested: requested.length > 0, error };
}

export function authorizeResult(origin: string, request: AuthRequest, result: { code: string } | { error: string }) {
  const url = new URL(request.redirectUri);
  for (const [key, value] of Object.entries(result)) url.searchParams.set(key, value);
  if (request.state) url.searchParams.set("state", request.state);
  url.searchParams.set("iss", origin);
  return url.href;
}
