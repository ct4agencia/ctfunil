import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WorkspaceFrame } from "@/components/workspace/WorkspaceFrame";
import { requireAdmin } from "@/lib/quiz/admin-guard";
import { IntegrationsOverview } from "./IntegrationsOverview";

export const metadata: Metadata = { title: "Integrações · CTFunil" };

export default async function IntegrationsPage() {
  const auth = await requireAdmin();
  if (!auth.ok) redirect("/admin/login?next=%2Fctfunil%2Fintegracoes");

  return (
    <WorkspaceFrame title="Integrações" accountEmail={auth.user.email}>
      <IntegrationsOverview />
    </WorkspaceFrame>
  );
}
