import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { WorkspaceFrame } from "@/components/workspace/WorkspaceFrame";

export const integrationLink = "inline-flex min-h-10 w-fit items-center gap-2 rounded-lg border border-ct-line bg-ct-surface px-3 text-sm font-semibold text-ct-ink hover:bg-ct-selected";

export function IntegrationPanel({ title, description, email, children }: {
  title: string; description: string; email?: string; children: ReactNode;
}) {
  return (
    <WorkspaceFrame title={title} accountEmail={email}>
      <div className="mx-auto w-full max-w-[1060px]">
        <Link href="/ctfunil/integracoes" className="mb-4 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-ct-blue hover:underline">
          <ChevronLeft size={16} aria-hidden="true" /> Integrações
        </Link>
        <header className="ct-page-heading"><div><h1>{title}</h1><p>{description}</p></div></header>
        <div className="mt-6 space-y-5">{children}</div>
      </div>
    </WorkspaceFrame>
  );
}
