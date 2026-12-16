/**
 * A lead girou a roleta: grava a data de hoje no campo UPSELL_ROLETA_GIROU_EM
 * da DataCrazy e passa o lead pelo fluxo WEBHOOK SISTEMA CT4, que avisa o
 * Gestão (tag FILA V2 por 5 min). É a etapa "Giraram" do RELATÓRIO - UPSELL.
 *
 * A roleta chama no 1º toque em GIRAR AGORA, só com `?lid=` no link (o id do
 * lead na DataCrazy, que o botão do fluxo 3. PRÉ-OFERTA põe na URL). O nome do
 * campo, o fluxo e a chave ficam aqui no servidor; o navegador só manda o lid.
 *
 * Travas:
 * - só grava em lead que recebeu a pré-oferta ou clicou no botão (os campos que
 *   o fluxo 3 grava antes da página abrir): um lid qualquer não vira giro;
 * - se o lead já girou hoje, não grava nem avisa o Gestão de novo.
 *
 * Responde sempre `{ ok }`, sem nenhum dado do lead. Qualquer falha responde
 * `ok: false` e a roleta segue normal.
 */

const API = "https://api.g1.datacrazy.io/api/v1";
const LID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ids da conta CT4 na DataCrazy (o valor fica preso ao id; os fluxos leem pelo nome)
const CAMPO_GIROU = "e476d9ed-5346-432f-b866-a7a568e2d6d2"; // UPSELL_ROLETA_GIROU_EM
const CAMPOS_ANTES = [
  "284d37c5-fccf-475f-becc-acb29d21e961", // UPSELL_PRE_OFERTA_ENVIADA_EM
  "1635545e-2188-4fd6-9d15-859b38953b9f", // UPSELL_ROLETA_CLICOU_EM
];
const FLUXO_WEBHOOK_SISTEMA = "625b911f-8f7e-448f-b301-5a89ac86d3d9"; // WEBHOOK SISTEMA CT4

type LinhaCampo = { value?: unknown; additionalField?: { id?: unknown } };

/** Data de hoje em Brasília, no formato que os fluxos gravam (meio-dia UTC). */
function hojeBrasilia(): string {
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  return `${dia}T12:00:00.000Z`;
}

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const resposta = (ok: boolean) => Response.json({ ok }, { headers });

  const corpo = (await request.json().catch(() => null)) as { lid?: unknown } | null;
  const lid = typeof corpo?.lid === "string" ? corpo.lid : "";
  if (!LID.test(lid)) return new Response(null, { status: 400, headers });

  const token = process.env.DATACRAZY_API_TOKEN;
  if (!token) return resposta(false);
  const auth = { Authorization: `Bearer ${token}`, Accept: "application/json" };

  try {
    const r = await fetch(`${API}/crm/additional-fields/lead/${lid}`, {
      headers: auth, cache: "no-store", signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) return resposta(false);
    const lido: unknown = await r.json();
    const linhas: LinhaCampo[] = Array.isArray(lido)
      ? lido
      : Array.isArray((lido as { data?: unknown })?.data) ? (lido as { data: LinhaCampo[] }).data : [];
    const valor = (id: string) => {
      const v = linhas.find((l) => l.additionalField?.id === id)?.value;
      return typeof v === "string" ? v.trim() : "";
    };

    if (!CAMPOS_ANTES.some((id) => valor(id))) return resposta(false);
    const hoje = hojeBrasilia();
    if (valor(CAMPO_GIROU).slice(0, 10) === hoje.slice(0, 10)) return resposta(true);

    // PUT cria o valor quando o lead ainda não tem (é o que o painel usa)
    const grava = await fetch(`${API}/crm/additional-fields/lead/${lid}/${CAMPO_GIROU}`, {
      method: "PUT",
      headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ value: hoje }),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!grava.ok) return resposta(false);

    // sem isto o valor fica só na DataCrazy e não chega ao Gestão
    const avisa = await fetch(`${API}/crm/flows/triggers/leads/execute-lead`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ flowId: FLUXO_WEBHOOK_SISTEMA, leadId: lid }),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    return resposta(avisa.ok);
  } catch {
    return resposta(false);
  }
}
