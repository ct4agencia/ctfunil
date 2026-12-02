import { whatsappNumber } from "@/lib/quiz/wabas";

type Instance = {
  id?: unknown;
  name?: unknown;
  platform?: unknown;
  isActive?: unknown;
  deletedAt?: unknown;
  phone?: unknown;
  phoneNumber?: unknown;
  displayPhoneNumber?: unknown;
  config?: { phone?: unknown; phoneNumber?: unknown; displayPhoneNumber?: unknown };
};

function instancePhone(instance: Instance): string | null {
  const phones = [
    instance.displayPhoneNumber, instance.phoneNumber, instance.phone,
    instance.config?.displayPhoneNumber, instance.config?.phoneNumber, instance.config?.phone,
  ];
  for (const value of phones) {
    if (typeof value !== "string") continue;
    const phone = whatsappNumber(value);
    if (phone) return phone;
  }
  return null;
}

export async function findDataCrazyWaba(id: string) {
  const token = process.env.DATACRAZY_API_TOKEN;
  if (!token || !/^[a-f0-9]{24}$/i.test(id)) return null;

  const response = await fetch(`https://api.g1.datacrazy.io/api/v1/instances/${id}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(3500),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Consulta de instância indisponível.");

  const instance: Instance | null = await response.json();
  if (instance?.id !== id || instance.platform !== "WHATSAPP" || instance.deletedAt || instance.isActive === false) return null;
  const phone = instancePhone(instance);
  if (!phone) return null;
  const name = typeof instance.name === "string" ? instance.name.trim().slice(0, 120) : "";
  return { instance_id: id, phone, name: name || null };
}
