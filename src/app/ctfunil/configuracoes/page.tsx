import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/quiz/admin-guard";
import { createAdminClient } from "@/lib/supabase/server";
import type { WabaRow } from "./WabaSettings";
import { listMcpTokens } from "./mcp-actions";
import SettingsWorkspace from "./SettingsWorkspace";

export const metadata: Metadata = { title: "Configurações · CTFunil" };

export default async function SettingsPage({ searchParams }: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const section = tab === "assistente" || tab === "importacao" || tab === "wabas" || tab === "mcp" ? tab : "geral";
  const auth = await requireAdmin();
  if (!auth.ok) redirect("/admin/login?next=" + encodeURIComponent("/ctfunil/configuracoes?tab=" + section));
  let wabas: WabaRow[] | null = null;
  if (section === "wabas") {
    try {
      const { data, error } = await createAdminClient().from("waba_instances")
        .select("instance_id,phone,name,created_at").order("created_at", { ascending: false }).order("instance_id");
      if (!error) wabas = data;
    } catch {
      // O preview de consulta não tem acesso administrativo.
    }
  }
  return <SettingsWorkspace section={section} accountEmail={auth.user.email} wabas={wabas} mcpTokens={section === "mcp" ? await listMcpTokens() : null} />;
}
