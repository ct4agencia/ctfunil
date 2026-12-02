import { WABA_INSTANCE, whatsappNumber } from "@/lib/quiz/wabas";
import { createAdminClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const instance = new URL(request.url).searchParams.get("instance") ?? "";
  const headers = { "Cache-Control": "no-store" };
  if (!WABA_INSTANCE.test(instance)) return new Response(null, { status: 400, headers });

  try {
    const { data, error } = await createAdminClient()
      .from("waba_instances").select("phone").eq("instance_id", instance).maybeSingle();
    if (error) return new Response(null, { status: 503, headers });
    const phone = whatsappNumber(data?.phone ?? "");
    return phone ? Response.json({ phone }, { headers }) : new Response(null, { status: 404, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
