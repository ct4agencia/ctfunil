import { isWorkspaceAdminEmail } from "@/lib/workspace-admin-email";
import "server-only";
import { profileAvatar } from "@/lib/assistant/profile-avatar";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { listFunnelsDb } from "@/lib/quiz/funnels-db";
import { isOfficialWorkspaceHost } from "@/lib/workspace-preview";
import attributionDaily from "./workspace-attribution-daily-data.json";
import attribution from "./workspace-attribution-data.json";
import adAccountSnapshot from "./workspace-ad-account-data.json";
import sales from "./workspace-sales-data.json";
import vsl from "./workspace-vsl-data.json";
import quiz from "./workspace-quiz-data.json";
import quizDaily from "./workspace-quiz-daily-data.json";
import diagnosis from "./workspace-diagnosis-data.json";
import diagnosisDaily from "./workspace-diagnosis-daily-data.json";
import leadsDaily from "./workspace-leads-daily-data.json";
import snapshot from "./workspace-real-data.json";

async function getAuthorizedWorkspaceUser() {
  if (!process.env.ADMIN_EMAIL?.trim()) return null;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    return user && isWorkspaceAdminEmail(user.email) ? { user, supabase } : null;
  } catch {
    return null;
  }
}

export async function getWorkspaceSnapshot() {
  const session = await getAuthorizedWorkspaceUser();
  if (!session) redirect("/admin/login");
  return { ...workspaceSnapshot(await workspaceCatalog(session.supabase)), accountEmail: session.user.email };
}

export async function getWorkspaceSnapshotIfAuthorized() {
  const session = await getAuthorizedWorkspaceUser();
  if (!session) return null;
  const { user, supabase } = session;
  const avatarUrl = profileAvatar(user.user_metadata?.avatar_url);
  return { ...workspaceSnapshot(await workspaceCatalog(supabase)), avatarUrl, accountEmail: user.email, accountId: user.id };
}

/** Painel oficial: a biblioteca vem inteira do banco, com rascunhos, sem a captura. */
async function officialCatalog() {
  if (!isOfficialWorkspaceHost((await headers()).get("host"))) return null;
  const live = await listFunnelsDb();
  if (!live.length) return null;
  return live.map(funnel => ({
    name: funnel.name,
    slug: funnel.slug,
    niche: funnel.niche ?? null,
    domain: funnel.domain ?? null,
    engine: funnel.engine ?? "layers",
    status: funnel.status,
    palette_id: funnel.palette_id,
    updated_at: funnel.updated_at,
  }));
}

async function workspaceCatalog(supabase: Awaited<ReturnType<typeof createClient>>) {
  const official = await officialCatalog();
  if (official) return official;
  const { data, error } = await supabase.from("funnels")
    .select("slug,name,niche,domain,engine:settings->>engine,status,palette_id,updated_at")
    .eq("status", "published")
    .order("updated_at", { ascending: false })
    .order("slug");
  if (error || !Array.isArray(data) || !data.length) return snapshot.funnels;

  const capturedSlugs = new Set(snapshot.funnels.map(funnel => funnel.slug));
  return [...data.filter(funnel => !capturedSlugs.has(funnel.slug)), ...snapshot.funnels];
}

function workspaceSnapshot(funnels: Awaited<ReturnType<typeof workspaceCatalog>>) {
  const accountAds = new Map<string, string[]>();
  if (adAccountSnapshot.attributionCapturedAt === attribution.captured_at) {
    const accountByAd = new Map(adAccountSnapshot.ads.map(ad => [`${ad.id}:${ad.campaignId}`, ad.accountId]));
    for (const creative of attribution.creatives) {
      if (creative.source !== "FB") continue;
      const ad = /\|(\d+)$/.exec(creative.content)?.[1];
      const campaign = /\|(\d+)$/.exec(creative.campaign)?.[1];
      if (!ad || !campaign) continue;
      const account = accountByAd.get(`${ad}:${campaign}`);
      if (!account) continue;
      const entries = accountAds.get(account) ?? [];
      entries.push(creative.content);
      accountAds.set(account, entries);
    }
  }
  return {
    ...snapshot,
    funnels,
    analytics: { ...snapshot.analytics, traffic: attribution.traffic, creatives: attribution.creatives },
    vsl,
    sales,
    quiz: { ...quiz, daily: quizDaily.capturedAt === quiz.captured_at ? quizDaily.rows : undefined },
    diagnosis: { ...diagnosis, daily: diagnosisDaily.capturedAt === diagnosis.captured_at ? diagnosisDaily.rows : undefined },
    leadsDaily: leadsDaily.capturedAt === snapshot.capturedAt ? leadsDaily : undefined,
    attributionDaily: attributionDaily.capturedAt === attribution.captured_at ? attributionDaily : undefined,
    attributionCapturedAt: attribution.captured_at,
    adAccounts: adAccountSnapshot.accounts.flatMap(account => {
      const creatives = accountAds.get(account.id);
      return creatives?.length ? [{ ...account, creatives }] : [];
    }),
  };
}
