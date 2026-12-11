import Link from "next/link";
import { ArrowRight, Cable, Database, Play, Webhook, type LucideIcon } from "lucide-react";

type Connection = {
  name: string;
  description: string;
  status: string;
  icon: LucideIcon;
  action?: { label: string; href: string };
};

const connections: Connection[] = [
  {
    name: "Webhooks",
    description: "Configure o envio de eventos nas configurações de cada funil.",
    status: "Por funil",
    icon: Webhook,
    action: { label: "Abrir meus funis", href: "/dashboard?tab=quizzes" },
  },
  {
    name: "DataCrazy",
    description: "Use os webhooks do funil para configurar a entrega de leads e eventos da VSL.",
    status: "Via webhook",
    icon: Database,
    action: { label: "Abrir meus funis", href: "/dashboard?tab=quizzes" },
  },
  {
    name: "VTurb",
    description: "Abra o painel de VSLs para gerenciar as páginas de vídeo.",
    status: "Por VSL",
    icon: Play,
    action: { label: "Abrir painel de VSLs", href: "/admin" },
  },
];

function IntegrationRow({ connection }: { connection: Connection }) {
  const { name, description, status, icon: Icon, action } = connection;
  return (
    <li className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-3 px-4 py-4 sm:grid-cols-[2.5rem_minmax(0,1fr)_auto_auto] sm:gap-x-4 sm:px-5">
      <span className="grid size-10 place-items-center rounded-xl border border-ct-line bg-ct-raised text-ct-blue">
        <Icon size={18} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-ct-ink">{name}</h3>
        <p className="mt-1 text-sm leading-snug text-ct-dim">{description}</p>
      </div>
      <span className="col-start-2 w-fit rounded-full border border-ct-line bg-ct-raised px-2.5 py-1 text-xs text-ct-dim sm:col-start-auto">
        {status}
      </span>
      {action && (
        <Link href={action.href}
          aria-label={`${action.label} · ${name}`}
          className="col-start-2 inline-flex min-h-11 w-fit items-center gap-2 rounded-lg border border-ct-line bg-ct-surface px-3 text-sm font-semibold text-ct-ink hover:bg-ct-selected sm:col-start-auto sm:min-h-9">
          {action.label}<ArrowRight size={14} aria-hidden="true" />
        </Link>
      )}
    </li>
  );
}

export function IntegrationsOverview() {
  return (
    <div className="mx-auto w-full max-w-[1060px]">
      <header className="ct-page-heading">
        <div><h1>Central de Integrações</h1><p>Acesse as configurações de eventos, vídeos e assistentes do workspace.</p></div>
      </header>

      <section className="mt-6" aria-labelledby="integration-events">
        <h2 id="integration-events" className="mb-3 text-base font-semibold text-ct-ink">Dados e automações</h2>
        <ul className="ct-panel divide-y divide-ct-line">
          {connections.map(connection => <IntegrationRow key={connection.name} connection={connection} />)}
        </ul>
      </section>

      <section className="mt-7" aria-labelledby="integration-assistants">
        <h2 id="integration-assistants" className="mb-3 text-base font-semibold text-ct-ink">Assistentes externos</h2>
        <ul className="ct-panel">
          <IntegrationRow connection={{
            name: "MCP",
            description: "Conecte ChatGPT, Claude e Codex e gerencie as permissões de acesso.",
            status: "Via HTTP",
            action: { label: "Gerenciar MCP", href: "/ctfunil/configuracoes?tab=mcp" },
            icon: Cable,
          }} />
        </ul>
      </section>
    </div>
  );
}
