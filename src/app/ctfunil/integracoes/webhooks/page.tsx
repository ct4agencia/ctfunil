import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/quiz/admin-guard";
import { workspaceLiveReader } from "@/lib/quiz/workspace-live-read";
import { IntegrationPanel, integrationLink } from "../integration-panel";
import { describeWebhook, vslWebhookDescription, webhookTypes } from "./inventory";

export const metadata: Metadata = { title: "DataCrazy e Webhooks · CTFunil" };

const pageSize = 24;
const builder = (slug: string) => `/builder/${encodeURIComponent(slug)}`;

export default async function WebhooksPage({ searchParams }: { searchParams: Promise<{ pagina?: string; origem?: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) redirect("/admin/login?next=%2Fctfunil%2Fintegracoes%2Fwebhooks");

  const { pagina, origem } = await searchParams;
  const fromVsl = origem === "vsl";
  const page = Math.max(1, Math.min(1000, (pagina && /^\d+$/.test(pagina) ? Number(pagina) : 1)));
  const start = (page - 1) * pageSize;
  const db = workspaceLiveReader((await headers()).get("host"), auth.supabase);
  const result = db && !fromVsl ? await db.from("funnels").select("slug,name,status,webhooks", { count: "exact" })
    .not("webhooks", "is", null).neq("webhooks", "[]")
    .order("name").order("slug").range(start, start + pageSize - 1) : null;
  const vslResult = db && fromVsl ? await db.from("webhooks")
    .select("id,vsl_id,name,enabled,trigger_event,method,content_type,component_id,api_url", { count: "exact" })
    .order("vsl_id").order("id").range(start, start + pageSize - 1) : null;
  const ids = [...new Set((vslResult?.data ?? []).map(row => row.vsl_id))];
  const vsls = db && ids.length ? await db.from("vsls").select("id,name,slug").in("id", ids) : null;
  const vslNames = new Map((vsls?.data ?? []).map(row => [row.id, row.name || row.slug]));
  const groups = (result?.data ?? []).flatMap(funnel => {
    const rows = (Array.isArray(funnel.webhooks) ? funnel.webhooks : []).map(describeWebhook).filter(row => row !== null);
    return rows.length ? [{ slug: funnel.slug, name: funnel.name, status: funnel.status, rows }] : [];
  });
  const pages = Math.max(1, Math.ceil(((fromVsl ? vslResult : result)?.count ?? 0) / pageSize));
  const href = (next: number) => `/ctfunil/integracoes/webhooks?pagina=${next}${fromVsl ? "&origem=vsl" : ""}`;

  return (
    <IntegrationPanel title="DataCrazy e Webhooks" email={auth.user.email}
      description="Veja onde cada webhook está configurado, o que dispara o envio e quais dados ele envia.">
      <nav aria-label="Origem dos webhooks" className="flex flex-wrap gap-2">
        <Link href="/ctfunil/integracoes/webhooks" aria-current={!fromVsl ? "page" : undefined} className={integrationLink}>Funis</Link>
        <Link href="/ctfunil/integracoes/webhooks?origem=vsl" aria-current={fromVsl ? "page" : undefined} className={integrationLink}>VSLs do painel</Link>
      </nav>
      <details className="ct-panel p-4 sm:p-5">
        <summary className="cursor-pointer font-semibold">Tipos de webhook</summary>
        <dl className="mt-3 divide-y divide-ct-line">
          {Object.values(webhookTypes).map(type => <div key={type.title} className="py-3">
            <dt className="text-sm font-semibold">{type.title}</dt>
            <dd className="mt-1 text-sm text-ct-dim">{type.when} {type.payload}</dd>
          </div>)}
          {fromVsl && <div className="py-3"><dt className="text-sm font-semibold">A cada etapa</dt>
            <dd className="mt-1 text-sm text-ct-dim">Disponível no cadastro. O fluxo de etapas da VSL não dispara este tipo.</dd></div>}
        </dl>
      </details>

      <section aria-labelledby="configured-hooks">
        <h2 id="configured-hooks" className="mb-3 text-base font-semibold">Webhooks configurados</h2>
        {fromVsl ? (
          !vslResult || vslResult.error || !vslResult.data?.length ? <p className="ct-panel p-5 text-sm text-ct-dim">{
            !vslResult ? "Consulte as VSLs no painel oficial."
              : vslResult.error ? "Não foi possível consultar os webhooks de VSL."
              : "Nenhum webhook de VSL cadastrado nesta página."
          }</p> : <ul className="ct-panel divide-y divide-ct-line">
            {vslResult.data.map(entry => {
              const row = describeWebhook(entry);
              const kind = vslWebhookDescription(entry.trigger_event);
              return <li key={entry.id} className="flex flex-wrap justify-between gap-3 p-4 sm:px-5">
                <div className="min-w-0 text-sm">
                  <h3 className="font-semibold">{row?.name || kind.title}</h3>
                  <p className="mt-1 text-ct-dim">VSL {vslNames.get(entry.vsl_id) || entry.vsl_id} · {kind.title} · {row?.status}</p>
                  <p className="mt-1 text-ct-dim">{kind.payload}</p>
                  <p className="mt-1 break-words text-xs text-ct-dim">{[row?.host, row?.method, row?.format, row?.component && `Componente ${row.component}`].filter(Boolean).join(" · ")}</p>
                </div>
                <Link href={`/admin/vsls/${encodeURIComponent(entry.vsl_id)}/settings`} className={integrationLink}>Configurações da VSL</Link>
              </li>;
            })}
          </ul>
        ) : <>
        {(!result || result.error) && <p className="ct-panel p-5 text-sm text-ct-dim">
          {result?.error ? "Não foi possível consultar os webhooks. Atualize a página para tentar novamente." : "A consulta dos webhooks cadastrados está disponível no painel oficial."}
        </p>}
        {result && !result.error && groups.length === 0 && <p className="ct-panel p-5 text-sm text-ct-dim">Nenhum webhook cadastrado nesta página.</p>}
        <div className="grid gap-4">
          {groups.map(funnel => (
            <section key={funnel.slug} className="ct-panel overflow-hidden">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ct-line px-4 py-3 sm:px-5">
                <div><h3 className="font-semibold">{funnel.name}</h3>
                  <p className="mt-1 text-xs text-ct-dim">/{funnel.slug} · {funnel.status === "draft" ? "Rascunho" : funnel.status === "published" ? "Publicado" : "Status não informado"}</p>
                </div>
                <Link href={builder(funnel.slug)} className={integrationLink}>Abrir construtor</Link>
              </header>
              <ul className="divide-y divide-ct-line">
                {funnel.rows.map((row, index) => {
                  const type = row.type ? webhookTypes[row.type] : null;
                  return <li key={index} className="px-4 py-4 sm:px-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-sm">{row.name || type?.title || `Webhook ${index + 1}`}</strong>
                      <span className="rounded-full bg-ct-raised px-2 py-1 text-xs text-ct-dim">{row.status}</span>
                    </div>
                    <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                      <div><dt className="font-semibold">Gatilho</dt><dd className="text-ct-dim">{type ? `${type.title}. ${type.when}` : "Tipo não reconhecido."}{row.pitch ? ` Pitch configurado em ${row.pitch} s.` : ""}</dd></div>
                      <div><dt className="font-semibold">O que envia</dt><dd className="text-ct-dim">{type?.payload || "Consulte o webhook no construtor."}</dd></div>
                      <div><dt className="font-semibold">Onde está configurado</dt><dd className="break-words text-ct-dim">Construtor › Configurações › Webhooks{row.component ? ` · Componente ${row.component}` : ""}</dd></div>
                      <div><dt className="font-semibold">Destino</dt><dd className="break-all text-ct-dim">{[row.host, row.method, row.format].filter(Boolean).join(" · ") || "Destino não informado"}</dd></div>
                    </dl>
                  </li>;
                })}
              </ul>
            </section>
          ))}
        </div>
        </>}
        {(fromVsl ? vslResult && !vslResult.error : result && !result.error) && (pages > 1 || page > 1) && <nav className="mt-4 flex flex-wrap items-center gap-3" aria-label="Páginas dos webhooks">
          {page > 1 && <Link className={integrationLink} href={href(page > pages ? pages : page - 1)}>Anterior</Link>}
          <span className="text-sm text-ct-dim">Página {page} de {pages}</span>
          {page < pages && <Link className={integrationLink} href={href(page + 1)}>Próxima</Link>}
        </nav>}
      </section>
    </IntegrationPanel>
  );
}
