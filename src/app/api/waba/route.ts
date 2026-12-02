import { WABA_INSTANCE, whatsappNumber } from "@/lib/quiz/wabas";
import { findDataCrazyWaba } from "@/lib/quiz/wabas-datacrazy";
import { createAdminClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const instance = new URL(request.url).searchParams.get("instance") ?? "";
  const headers = { "Cache-Control": "no-store" };
  if (!WABA_INSTANCE.test(instance)) return new Response(null, { status: 400, headers });

  try {
    const wabas = createAdminClient().from("waba_instances");
    const { data, error } = await wabas.select("phone").eq("instance_id", instance).maybeSingle();
    if (error) return new Response(null, { status: 503, headers });
    const phone = whatsappNumber(data?.phone ?? "");
    if (phone) return Response.json({ phone }, { headers });

    const discovered = await findDataCrazyWaba(instance);
    if (!discovered) return new Response(null, { status: 404, headers });

    // Preserva um cadastro manual criado durante a consulta.
    const { error: insertError } = await wabas.upsert(discovered, { onConflict: "instance_id", ignoreDuplicates: true });
    if (insertError) return new Response(null, { status: 503, headers });
    const saved = await wabas.select("phone").eq("instance_id", instance).maybeSingle();
    if (saved.error) return new Response(null, { status: 503, headers });
    const savedPhone = whatsappNumber(saved.data?.phone ?? "");
    return Response.json({ phone: savedPhone || discovered.phone }, { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
