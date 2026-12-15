/**
 * A lead já resgatou o prêmio da roleta? Responde só `{ resgatado: boolean }`.
 *
 * O resgate acontece no WhatsApp: a lead manda a mensagem pronta e o fluxo da
 * oferta na DataCrazy grava a data num campo adicional (ex.:
 * UPSELL_OFERTA_ENVIADA_EM). A roleta não tem como saber se a mensagem saiu —
 * o clique no botão só abre o WhatsApp —, então pergunta aqui, pelo id do lead
 * que veio no link (`?lid=`), antes de reabrir o popup do prêmio.
 *
 * Nunca devolve o valor do campo nem outros dados do lead: só o booleano. Em
 * qualquer falha responde `false`, e a roleta mostra o popup como sempre — o
 * fluxo da oferta ainda barra a 2ª oferta do lado do CRM.
 */

const LID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// nome de campo adicional da conta (maiúsculas, dígitos, _, acentos e "?")
const CAMPO = /^[A-Z0-9_?ÁÉÍÓÚÂÊÔÃÕÇ]{3,60}$/;

type LinhaCampo = { value?: unknown; name?: unknown; additionalField?: { name?: unknown } };

/** Horas desde a data gravada no campo (ISO ou dd/mm/aaaa); null se não for data. */
function horasDesde(valor: string): number | null {
  const v = valor.trim();
  if (!v) return null;
  const br = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  const t = br ? Date.parse(`${br[3]}-${br[2]}-${br[1]}T12:00:00-03:00`) : Date.parse(v);
  return Number.isFinite(t) ? (Date.now() - t) / 3_600_000 : null;
}

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const nao = () => Response.json({ resgatado: false }, { headers });
  const q = new URL(request.url).searchParams;
  const lid = q.get("lid") ?? "";
  const campo = q.get("campo") ?? "";
  const dias = Math.min(60, Math.max(1, Number(q.get("dias")) || 7));
  if (!LID.test(lid) || !CAMPO.test(campo)) return new Response(null, { status: 400, headers });

  const token = process.env.DATACRAZY_API_TOKEN;
  if (!token) return nao();
  try {
    const r = await fetch(`https://api.g1.datacrazy.io/api/v1/crm/additional-fields/lead/${lid}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(3500),
    });
    if (!r.ok) return nao();
    const corpo: unknown = await r.json();
    const linhas: LinhaCampo[] = Array.isArray(corpo)
      ? corpo
      : Array.isArray((corpo as { data?: unknown })?.data) ? (corpo as { data: LinhaCampo[] }).data : [];
    const linha = linhas.find((l) => (l.additionalField?.name ?? l.name) === campo);
    const h = typeof linha?.value === "string" ? horasDesde(linha.value) : null;
    // −24 h de folga: o fluxo grava a DATA (meio-dia UTC), que pode estar "no futuro"
    return Response.json({ resgatado: h !== null && h >= -24 && h < dias * 24 }, { headers });
  } catch {
    return nao();
  }
}
