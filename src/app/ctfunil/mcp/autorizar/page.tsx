import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/quiz/admin-guard";
import { scopeLabels, type Scope } from "@/lib/mcp/catalog";
import { authorizeResult, oauthOrigin, parseAuthorization } from "@/lib/mcp/oauth";
import { authorizeChatGpt } from "./actions";
import { WorkspaceFrame } from "@/components/workspace/WorkspaceFrame";

export const metadata = { title: "Autorizar ChatGPT · CTFunil", robots: { index: false, follow: false } };

const descriptions: Record<Scope, string> = {
  leitura: "Listar funis e consultar suas configurações.",
  edicao: "Criar rascunhos, editar, configurar e duplicar funis.",
  publicacao: "Publicar ou despublicar um funil.",
  exclusao: "Excluir funis em rascunho.",
};

export default async function AuthorizePage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const origin = oauthOrigin((await headers()).get("host"));
  if (!origin) notFound();
  const query = new URLSearchParams();
  for (const [key, values] of Object.entries(await searchParams)) {
    for (const value of typeof values === "string" ? [values] : values ?? []) query.append(key, value);
  }
  const serialized = query.toString();
  const authorization = parseAuthorization(origin, query);
  if (!authorization) return <main className="ct-workspace ct-access"><section className="ct-access-form">
    <h1>Solicitação inválida</h1><p>Volte ao ChatGPT e tente conectar o CTFunil novamente.</p>
  </section></main>;
  if (authorization.error) redirect(authorizeResult(origin, authorization, { error: authorization.error }));
  const session = await requireAdmin();
  if (!session.ok) redirect("/admin/login?next=" + encodeURIComponent("/ctfunil/mcp/autorizar?" + serialized));


  return <WorkspaceFrame title="Autorizar ChatGPT" accountEmail={session.user.email}>
    <header className="ct-page-heading"><div><h1>Conectar ChatGPT</h1>
      <p>Escolha o que o ChatGPT pode fazer na sua conta do CTFunil.</p></div></header>
    <form action={authorizeChatGpt.bind(null, serialized)} className="ct-panel max-w-xl space-y-5 px-6 py-5">
      <fieldset className="space-y-3"><legend className="mb-3 font-semibold">Permissões solicitadas</legend>
        {authorization.scopes.map(scope => <label key={scope} className="flex items-start gap-3 rounded-lg border border-ct-line p-3">
          <input type="checkbox" className="mt-1" name="scope" value={scope}
            defaultChecked={scope === "leitura" || (authorization.scopeRequested && authorization.scopes.length === 1)} />
          <span><strong>{scopeLabels[scope]}</strong><span className="block text-sm text-ct-dim">{descriptions[scope]}</span></span>
        </label>)}
      </fieldset>
      <p className="text-sm text-ct-dim">Você pode revogar esta conexão em Configurações → MCP.</p>
      <div className="flex flex-wrap gap-3">
        <button className="ct-action-link" name="decision" value="allow">Autorizar</button>
        <button className="rounded-lg border border-ct-line px-4" name="decision" value="deny">Cancelar</button>
      </div>
    </form>
  </WorkspaceFrame>;
}
