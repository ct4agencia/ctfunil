import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/server";
import { createLayersFunnel, DEFAULT_CREATION } from "@/lib/quiz/creation";
import { duplicateFunnelDb, publishFunnelDb } from "@/lib/quiz/funnels-db";
import type { Funnel } from "@/lib/quiz/types";
import { catalog, type Scope } from "./catalog";

type ToolName = keyof typeof catalog;
const baseUrl = "https://ctfunil.vercel.app";
const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,119}$/);
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const title = z.string().trim().min(1).max(120);
const text = z.string().max(4000);
const https = z.url({ protocol: /^https$/ }).max(2048);
const destination = z.union([id, https]);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const option = z.object({ id, label: title, points: z.number().int().min(-1000).max(1000).optional(),
  destination: destination.optional(), image: https.optional() }).strict();
const block = z.discriminatedUnion("type", [
  z.object({ id, type: z.literal("text"), content: z.object({ text }).strict() }).strict(),
  z.object({ id, type: z.literal("image"), content: z.object({ image: z.object({ src: https }).strict() }).strict() }).strict(),
  z.object({ id, type: z.literal("options"), content: z.object({ options: z.array(option).min(1).max(30), required: z.boolean().optional() }).strict() }).strict(),
  z.object({ id, type: z.literal("button"), content: z.object({ label: title, type: z.enum(["next", "redirect"]), destination }).strict() }).strict(),
  z.object({ id, type: z.literal("field"), content: z.object({ type: z.enum(["text", "email", "phone"]), name: id, title, required: z.boolean() }).strict() }).strict(),
]);
const stage = z.object({ id, title, layers: z.array(block).max(80) }).strict();
const confirmed = { slug, confirmar_slug: slug.describe("Preencha somente após o usuário confirmar explicitamente o slug e a ação.") };

function refs(slug: string) {
  return { slug, editor_url: `${baseUrl}/builder/${slug}` };
}

function refresh(slug: string) {
  revalidatePath("/dashboard");
  revalidatePath(`/builder/${slug}`);
  revalidatePath(`/q/${slug}`);
  revalidatePath(`/${slug}`);
}

const escape = (value: string) => value.replace(/[&<>"']/g, character =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);

export function createMcpServer(credential: { id: string; scopes: Scope[]; oauth: boolean }) {
  const server = new McpServer({ name: "CTFunil", version: "1.0.0" });
  const db = createAdminClient();

  function register<T extends z.ZodRawShape>(name: ToolName, shape: T,
    handler: (args: z.output<z.ZodObject<T>>) => Promise<unknown>) {
    const { scope, description } = catalog[name];
    if (!credential.scopes.includes(scope)) return;
    const schema = z.object(shape).strict();
    server.registerTool<never, typeof schema>(name, {
      description, inputSchema: schema,
      ...(credential.oauth ? { _meta: { securitySchemes: [{ type: "oauth2", scopes: [scope] }] } } : {}),
      annotations: { readOnlyHint: scope === "leitura", destructiveHint: scope !== "leitura", openWorldHint: false },
    }, async input => {
      const args = schema.parse(input);
      const target = "slug" in args && typeof args.slug === "string" ? args.slug : null;
      try {
        if (scope !== "leitura") {
          const { data: event, error } = await db.from("ctfunil_mcp_activity")
            .insert({ token_id: credential.id, operation: name, target, outcome: "iniciado" })
            .select("id").single();
          if (error) throw new Error("Não foi possível registrar a operação.");
          let output: unknown;
          try {
            output = await handler(args);
          } catch (cause) {
            await db.from("ctfunil_mcp_activity").update({ outcome: "falhou" }).eq("id", event.id);
            throw cause;
          }
          const affected = output && typeof output === "object" && "slug" in output ? output.slug : target;
          await db.from("ctfunil_mcp_activity").update({ outcome: "concluido", target: affected }).eq("id", event.id);
          return { content: [{ type: "text", text: JSON.stringify(output) }] };
        }
        return { content: [{ type: "text", text: JSON.stringify(await handler(args)) }] };
      } catch (error) {
        return { isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : "O CTFunil não conseguiu concluir a operação." }] };
      }
    });
  }

  async function getFunnel(slug: string) {
    const { data, error } = await db.from("funnels")
      .select("slug,name,niche,logo,domain,status,steps,settings,checkout_url,updated_at").eq("slug", slug).maybeSingle();
    if (error || !data) throw new Error("Funil não encontrado ou indisponível.");
    return data;
  }

  async function saveDraft(slug: string, updatedAt: string | null, fields: Record<string, unknown>) {
    if (!updatedAt) throw new Error("O rascunho não tem uma versão editável.");
    const { data, error } = await db.from("funnels").update({ ...fields, updated_at: new Date().toISOString() })
      .eq("slug", slug).eq("status", "draft").eq("updated_at", updatedAt).select("slug").maybeSingle();
    if (error || !data) throw new Error("O funil precisa estar em rascunho e a versão deve estar atualizada.");
    refresh(slug);
    return refs(slug);
  }

  register("listar_funis", { pagina: z.number().int().min(1).max(1000).default(1) }, async ({ pagina }) => {
    const offset = (pagina - 1) * 50;
    const { data, error } = await db.from("funnels").select("slug,name,status,domain,updated_at")
      .order("updated_at", { ascending: false }).order("slug").range(offset, offset + 49);
    if (error) throw new Error("Não foi possível listar os funis.");
    return { pagina, funis: data };
  });

  register("consultar_funil", { slug }, async ({ slug }) => {
    const row = await getFunnel(slug);
    const settings = row.settings as Funnel["settings"];
    const pixels = settings?.pixels;
    return { ...row, settings: { engine: settings?.engine, design: settings?.design, header: settings?.header,
      seo: settings?.seo, pixels: { facebook_pixel_id: pixels?.facebook_pixel_id, google_analytics_id: pixels?.google_analytics_id } }, ...refs(slug) };
  });

  register("criar_funil", { nome: title, modelo: z.enum(["blank", "quiz", "capture", "offer"]).default("blank") },
    async ({ nome, modelo }) => {
      const label = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
      const slug = `${label || "funil"}-${crypto.randomUUID().slice(0, 8)}`;
      const funnel = createLayersFunnel({ ...DEFAULT_CREATION, name: nome, template: modelo }, slug);
      const { error } = await db.from("funnels").insert({ slug, name: funnel.name, palette_id: funnel.paletteId,
        steps: funnel.steps, settings: funnel.settings, status: "draft", updated_at: new Date().toISOString() });
      if (error) throw new Error("Não foi possível criar o rascunho.");
      refresh(slug);
      return refs(slug);
    });

  register("editar_funil", { slug, nome: title.optional(),
    etapas: z.array(stage).min(1).max(40).optional().describe("Substitui todas as etapas. Use o editor para componentes fora deste esquema.") },
  async ({ slug, nome, etapas }) => {
    const row = await getFunnel(slug);
    if (!nome && !etapas) throw new Error("Informe o nome ou as etapas.");
    if (etapas && row.settings?.engine !== "layers") throw new Error("A edição de etapas exige um funil Layers.");
    if (etapas) {
      const ids = etapas.flatMap(step => [step.id, ...step.layers.map(layer => layer.id)]);
      if (new Set(ids).size !== ids.length) throw new Error("Os IDs das etapas e dos blocos devem ser únicos.");
    }
    const steps = etapas?.map(step => ({ ...step, layers: step.layers.map(layer =>
      layer.type === "text" ? { ...layer, content: { text: escape(layer.content.text) } } : layer.type === "options"
        ? { ...layer, content: { ...layer.content, options: layer.content.options.map(({ image, ...option }) => ({ ...option, ...(image ? { image: { src: image } } : {}) })) } }
        : layer) }));
    return saveDraft(slug, row.updated_at, { ...(nome ? { name: nome } : {}), ...(steps ? { steps } : {}) });
  });

  register("configurar_funil", { slug,
    dominio: z.string().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/).nullable().optional(),
    checkout: https.nullable().optional(),
    design: z.object({ backgroundColor: color.optional(), themeColor: color.optional(), titleColor: color.optional(), contentColor: color.optional() }).strict().optional(),
    cabecalho: z.object({ show_logo: z.boolean().optional(), show_progress: z.boolean().optional(), show_back: z.boolean().optional() }).strict().optional(),
    seo: z.object({ title: title.optional(), description: z.string().max(300).optional(), ogImage: https.optional() }).strict().optional(),
    pixels: z.object({ facebook_pixel_id: z.string().regex(/^\d{5,25}$/).optional(),
      google_analytics_id: z.string().regex(/^G-[A-Z0-9]{4,20}$/).optional() }).strict().optional(),
  }, async ({ slug, dominio, checkout, design, cabecalho, seo, pixels }) => {
    const row = await getFunnel(slug);
    const settings = (row.settings ?? {}) as NonNullable<Funnel["settings"]>;
    return saveDraft(slug, row.updated_at, {
      ...(dominio !== undefined ? { domain: dominio } : {}),
      ...(checkout !== undefined ? { checkout_url: checkout } : {}),
      settings: { ...settings,
        ...(design ? { design: { ...settings.design, ...design } } : {}),
        ...(cabecalho ? { header: { ...settings.header, ...cabecalho } } : {}),
        ...(seo ? { seo: { ...settings.seo, ...seo } } : {}),
        ...(pixels ? { pixels: { ...settings.pixels, ...pixels } } : {}),
      },
    });
  });

  register("duplicar_funil", { slug }, async ({ slug }) => {
    await getFunnel(slug);
    const result = await duplicateFunnelDb(slug);
    if (!result.ok || !result.slug) throw new Error("Não foi possível duplicar o funil.");
    refresh(result.slug);
    return refs(result.slug);
  });

  function confirm(slug: string, confirmation: string) {
    if (slug !== confirmation) throw new Error("A confirmação precisa corresponder ao slug do funil.");
  }

  register("publicar_funil", confirmed, async ({ slug, confirmar_slug }) => {
    confirm(slug, confirmar_slug);
    const result = await publishFunnelDb(slug);
    if (!result.ok) throw new Error(result.error ?? "Não foi possível publicar.");
    refresh(slug);
    return { ...refs(slug), url_publica: `${baseUrl}/${slug}` };
  });

  register("despublicar_funil", confirmed, async ({ slug, confirmar_slug }) => {
    confirm(slug, confirmar_slug);
    const { data, error } = await db.from("funnels").update({ status: "draft", updated_at: new Date().toISOString() })
      .eq("slug", slug).eq("status", "published").select("slug").maybeSingle();
    if (error || !data) throw new Error("Não foi possível despublicar este funil.");
    refresh(slug);
    return refs(slug);
  });

  register("apagar_funil", confirmed, async ({ slug, confirmar_slug }) => {
    confirm(slug, confirmar_slug);
    const { data, error } = await db.from("funnels").delete().eq("slug", slug).eq("status", "draft").select("slug").maybeSingle();
    if (error || !data) throw new Error("Somente rascunhos existentes podem ser apagados.");
    refresh(slug);
    return { slug, apagado: true };
  });
  return server;
}
