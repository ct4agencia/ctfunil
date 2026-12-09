import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/quiz/admin-guard";
import { workspaceLiveReader } from "@/lib/quiz/workspace-live-read";
import { isOfficialWorkspaceHost } from "@/lib/workspace-preview";
import { vturbListPlayers } from "@/lib/vturb";
import { IntegrationPanel, integrationLink } from "../integration-panel";

export const metadata: Metadata = { title: "VTurb · CTFunil" };

export default async function VTurbPage({ searchParams }: { searchParams: Promise<{ testar?: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) redirect("/admin/login?next=%2Fctfunil%2Fintegracoes%2Fvturb");
  const { testar } = await searchParams;
  const host = (await headers()).get("host");
  const db = workspaceLiveReader(host, auth.supabase);
  const canTest = isOfficialWorkspaceHost(host);
  const configured = canTest && Boolean(process.env.VTURB_API_TOKEN?.trim());
  const didTest = testar === "1" && configured;
  const [vsls, players] = await Promise.all([
    db?.from("vsls").select("id,name,slug,vturb_player_id,vturb_account_id").order("name").order("id") ?? null,
    didTest ? vturbListPlayers() : null,
  ]);

  return (
    <IntegrationPanel title="VTurb" email={auth.user.email} description="Confira a conexão da API e a configuração de vídeo por VSL.">
      <section className="ct-panel p-4 sm:p-5" aria-labelledby="vturb-connection">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="vturb-connection" className="font-semibold">Conexão da API de Analytics</h2>
            <p className="mt-1 text-sm text-ct-dim">
              {!canTest ? "O teste da API está disponível no painel oficial."
                : !configured ? "Credencial ainda não configurada no servidor."
                : didTest && players ? "Conexão verificada."
                : didTest ? "Não foi possível consultar a VTurb. Verifique a credencial ou tente novamente."
                : "Credencial configurada no servidor."}
            </p>
          </div>
          {configured && <Link href="/ctfunil/integracoes/vturb?testar=1" prefetch={false} className={integrationLink}>Testar conexão</Link>}
        </div>
        {didTest && players && <p className="mt-4 text-sm" role="status">{players.length} {players.length === 1 ? "player encontrado" : "players encontrados"} na conta.</p>}
      </section>

      <section className="ct-panel overflow-hidden" aria-labelledby="vturb-settings">
        <header className="border-b border-ct-line p-4 sm:p-5">
          <h2 id="vturb-settings" className="font-semibold">Configuração nas VSLs</h2>
          <p className="mt-1 text-sm text-ct-dim">Player ID e Account ID são configurados no editor de cada VSL.</p>
        </header>
        {!vsls || vsls.error || !vsls.data?.length ? (
          <p className="p-5 text-sm text-ct-dim">{!vsls ? "A lista de VSLs está disponível no painel oficial."
            : vsls.error ? "Não foi possível carregar as VSLs."
            : "Nenhuma VSL cadastrada no painel."}</p>
        ) : <ul className="divide-y divide-ct-line">
          {vsls.data.map(vsl => <li key={vsl.id} className="flex flex-wrap justify-between gap-3 p-4 sm:p-5">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">{vsl.name}</h3>
              <p className="mt-1 break-all text-xs text-ct-dim">Player · {vsl.vturb_player_id || "Não configurado"}</p>
              <p className="mt-1 break-all text-xs text-ct-dim">Conta · {vsl.vturb_account_id || "Não configurada"}</p>
            </div>
            <Link href={`/admin/vsls/${encodeURIComponent(vsl.id)}`} className={integrationLink}>Configurar player</Link>
          </li>)}
        </ul>}
      </section>
      <div className="flex flex-wrap gap-2">
        <Link href="/analytics?tab=vsl" className={integrationLink}>Ver métricas de VSL</Link>
        <Link href="/admin" className={integrationLink}>Abrir painel de VSLs</Link>
      </div>
    </IntegrationPanel>
  );
}
