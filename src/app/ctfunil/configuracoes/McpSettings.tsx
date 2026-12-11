"use client";

import { useRef, useState, useTransition } from "react";
import { Cable, Copy, KeyRound, X } from "lucide-react";
import { catalog, MCP_URL, scopeLabels, type Scope } from "@/lib/mcp/catalog";
import { issueMcpToken, listMcpTokens, revokeMcpToken, type Credential } from "./mcp-actions";

const field = "w-full rounded-lg border border-ct-line bg-ct-raised px-3 py-2";
const secondary = "inline-flex min-h-10 items-center gap-2 rounded-lg border border-ct-line bg-ct-raised px-3 text-sm";
const snippet = {
  ChatGPT: MCP_URL,
  "Claude.ai": MCP_URL,
  MCP: `URL: ${MCP_URL}\nAuthorization: Bearer <seu-token>`,
  "Claude Code": `claude mcp add --transport http ctfunil ${MCP_URL} --header "Authorization: Bearer ${"${CTFUNIL_MCP_TOKEN}"}"`,
  Codex: `[mcp_servers.ctfunil]\nurl = "${MCP_URL}"\nbearer_token_env_var = "CTFUNIL_MCP_TOKEN"`,
};
type Client = keyof typeof snippet;
const date = (value: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date(value));

export default function McpSettings({ initial }: { initial: Credential[] | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [client, setClient] = useState<Client>("MCP");
  const [rows, setRows] = useState(initial);
  const [token, setToken] = useState("");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, run] = useTransition();

  function open(value: Client) {
    setCopied(false);
    setClient(value);
    dialog.current?.showModal();
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return <div className="max-w-[1100px] space-y-4">
    <section className="ct-panel px-6 py-5">
      <h2 className="flex items-center gap-2 text-base font-semibold"><Cable size={18} aria-hidden="true" /> Conexão MCP</h2>
      <p className="mt-2 text-sm text-ct-dim">Conecte ChatGPT por OAuth, ou use um token com Codex, Claude.ai e Claude Code.</p>
      <div className="mt-4 flex flex-wrap gap-2">{(Object.keys(snippet) as Client[]).map(item =>
        <button className={secondary} key={item} onClick={() => open(item)}>{item === "MCP" ? "Configurar MCP" : item}</button>
      )}</div>
    </section>
    <section className="ct-panel px-6 py-5">
      <h2 className="flex items-center gap-2 text-base font-semibold"><KeyRound size={18} aria-hidden="true" /> Tokens de acesso</h2>
      {rows === null ? <p className="mt-3 text-ct-dim">Gerenciamento de credenciais indisponível neste ambiente.</p> : <>
        <form className="my-4 grid gap-3" onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          setToken("");
          setNotice("");
          run(async () => {
            const result = await issueMcpToken(String(data.get("name") ?? ""), data.getAll("scope") as Scope[], Number(data.get("days")));
            if (result.token) {
              setToken(result.token);
              setCopied(false);
              setRows(await listMcpTokens());
            } else setNotice(result.error ?? "Falha ao gerar token.");
          });
        }}>
          <div className="grid gap-2 sm:grid-cols-[2fr_1fr_auto]">
            <input className={field} name="name" required maxLength={80} placeholder="Nome da credencial" aria-label="Nome da credencial" />
            <select className={field} name="days" defaultValue="30" aria-label="Validade">
              {[7, 30, 90].map(days => <option key={days} value={days}>{days} dias</option>)}
            </select>
            <button className="ct-action-link disabled:opacity-50" disabled={pending}>Gerar token</button>
          </div>
          <fieldset className="flex flex-wrap gap-3"><legend className="mb-2 text-sm font-semibold">Permissões</legend>
            {(Object.entries(scopeLabels) as [Scope, string][]).map(([key, label]) =>
              <label key={key} className="flex items-center gap-1.5"><input name="scope" type="checkbox" value={key} defaultChecked={key === "leitura"} />{label}</label>
            )}
          </fieldset>
        </form>
        {token && <div className="mb-4 rounded-lg border border-ct-line bg-ct-raised p-3">
          <p className="mb-2 text-sm">Copie o token agora. Ele só aparece nesta tela uma vez.</p>
          <code className="break-all text-xs">{token}</code>
          <div className="mt-2 flex gap-2">
            <button className={secondary} onClick={() => copy(token)}>{copied ? "Copiado" : "Copiar token"}</button>
            <button className={secondary} onClick={() => { setToken(""); setCopied(false); }}>Ocultar</button>
          </div>
        </div>}
        {notice && <p role="status" className="mb-3">{notice}</p>}
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="bg-ct-raised text-ct-dim"><tr>
            {["Nome", "Permissões", "Último uso", "Expira em", "Ações"].map(label => <th className="p-2" key={label}>{label}</th>)}
          </tr></thead>
          <tbody>{rows.length ? rows.map(row => <tr className="border-b border-ct-line" key={row.id}>
            <th className="p-2 font-medium">{row.name}</th>
            <td className="p-2">{row.scopes.map(scope => scopeLabels[scope]).join(", ")}</td>
            <td className="p-2">{row.last_used_at ? date(row.last_used_at) : "Nunca"}</td>
            <td className="p-2">{date(row.oauth_refresh_expires_at ?? row.expires_at)}</td>
            <td className="p-2">{row.revoked_at ? "Revogado" : <button className={secondary} disabled={pending} onClick={() => {
              if (!window.confirm(`Revogar o acesso de "${row.name}"?`)) return;
              run(async () => {
                const result = await revokeMcpToken(row.id);
                setNotice(result.error ?? "Credencial revogada.");
                setRows(await listMcpTokens());
              });
            }}>Revogar</button>}</td>
          </tr>) : <tr><td colSpan={5} className="p-3 text-ct-dim">Nenhum token gerado.</td></tr>}</tbody>
        </table></div>
      </>}
    </section>
    <section className="ct-panel px-6 py-5">
      <h2 className="text-base font-semibold">Ferramentas disponíveis</h2>
      <input className={`my-3 max-w-sm ${field}`} aria-label="Buscar ferramenta" placeholder="Buscar ferramenta" value={query} onChange={event => setQuery(event.target.value)} />
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="bg-ct-raised text-ct-dim"><tr><th className="p-2">Ferramenta</th><th className="p-2">O que faz</th><th className="p-2">Permissão</th></tr></thead>
        <tbody>{Object.entries(catalog).filter(([name, spec]) => `${name.replaceAll("_", " ")} ${spec.description}`.toLowerCase().includes(query.trim().toLowerCase()))
          .map(([name, spec]) => <tr className="border-b border-ct-line" key={name}>
          <th className="p-2 font-medium">{name.replaceAll("_", " ")}</th><td className="p-2">{spec.description}</td><td className="p-2">{scopeLabels[spec.scope]}</td>
        </tr>)}</tbody>
      </table></div>
    </section>
    <dialog ref={dialog} className="ct-settings-modal" aria-labelledby="mcp-title">
      <div className="ct-settings-surface">
        <header className="ct-settings-header">
          <h2 id="mcp-title" className="text-lg font-semibold">Configurar MCP</h2>
          <form method="dialog"><button className="ct-icon-button" aria-label="Fechar"><X size={18} /></button></form>
        </header>
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap gap-2">{(Object.keys(snippet) as Client[]).map(item => <button
            key={item} aria-pressed={client === item} className={`${secondary} aria-pressed:bg-ct-selected`}
            onClick={() => { setClient(item); setCopied(false); }}>{item}</button>)}</div>
          {client === "ChatGPT" ? <ol className="list-decimal space-y-2 pl-5 text-sm text-ct-dim">
            <li>No ChatGPT, abra Plugins e escolha Adicionar servidor MCP personalizado.</li>
            <li>Digite CTFunil como nome, cole a URL abaixo e selecione OAuth. Se houver opção de registro do cliente, selecione registro dinâmico.</li>
            <li>Crie o plugin, entre no CTFunil e autorize as permissões desejadas.</li>
            <li>Abra uma conversa com o plugin e peça para listar seus funis.</li>
          </ol> : client === "Claude.ai" ? <ol className="list-decimal space-y-2 pl-5 text-sm text-ct-dim">
            <li>Abra Configurações → Conectores → Adicionar conector personalizado.</li>
            <li>Cole a URL abaixo, selecione Chave de API e cole um token do CTFunil.</li>
            <li>Adicione o conector e peça para listar seus funis.</li>
          </ol> : <p className="text-sm text-ct-dim">{client === "MCP" ? "Use transporte HTTP e o cabeçalho de autorização."
            : client === "Codex" ? "Defina CTFUNIL_MCP_TOKEN no ambiente em que o Codex roda, adicione o trecho ao config.toml e reinicie o Codex."
            : "Defina CTFUNIL_MCP_TOKEN no terminal, rode o comando e confira em /mcp no Claude Code."}</p>}
          <pre className="overflow-auto rounded-lg border border-ct-line bg-ct-raised p-3 text-xs">{snippet[client]}</pre>
          <button className="ct-action-link" onClick={() => copy(snippet[client])}><Copy size={16} />{copied ? "Copiado" : client === "ChatGPT" || client === "Claude.ai" ? "Copiar URL" : "Copiar configuração"}</button>
        </div>
      </div>
    </dialog>
  </div>;
}
