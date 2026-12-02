"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/quiz/admin-guard";
import { WABA_INSTANCE, whatsappNumber } from "@/lib/quiz/wabas";
import { createAdminClient } from "@/lib/supabase/server";

export async function saveWaba(_previous: string, form: FormData): Promise<string> {
  if (!(await requireAdmin()).ok) return "Entre novamente para salvar.";
  const instance_id = String(form.get("instance_id") ?? "").trim();
  const phone = whatsappNumber(String(form.get("phone") ?? ""));
  const name = String(form.get("name") ?? "").trim();
  if (!WABA_INSTANCE.test(instance_id) || !phone || name.length > 120) {
    return "Informe uma instância válida e um número de WhatsApp com DDI.";
  }

  try {
    const { error } = await createAdminClient().from("waba_instances")
      .upsert({ instance_id, phone, name: name || null }, { onConflict: "instance_id" });
    if (error) return "Não foi possível salvar a instância.";
  } catch {
    return "Cadastro indisponível neste ambiente.";
  }
  revalidatePath("/ctfunil/configuracoes");
  return "Instância salva.";
}
