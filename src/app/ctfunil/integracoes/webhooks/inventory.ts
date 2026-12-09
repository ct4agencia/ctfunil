export const webhookTypes = {
  lead_capture: {
    title: "Captura de lead",
    when: "Ao enviar os dados da captura.",
    payload: "Nome, telefone, e-mail e, quando disponíveis, localização, respostas, origem de tráfego e progresso da VSL.",
  },
  click_component: {
    title: "Clique em componente",
    when: "Quando o evento do componente configurado chega ao fluxo de captura.",
    payload: "Dados da captura disponíveis e identificação do componente clicado.",
  },
  vsl_progress: {
    title: "Progresso da VSL",
    when: "A cada faixa de 10% assistida, com telefone no link.",
    payload: "Telefone, funil, vídeo, percentual assistido, ID e horário do evento. Nome e produto quando disponíveis.",
  },
  vsl_pitch: {
    title: "Chegou no pitch",
    when: "Ao atingir o tempo de pitch, com telefone no link.",
    payload: "Telefone, funil, vídeo, tempo do pitch, ID e horário do evento. Nome e produto quando disponíveis.",
  },
} as const;

type Trigger = keyof typeof webhookTypes;

export function describeWebhook(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entry = value as Record<string, unknown>;
  const type = typeof entry.trigger_event === "string" && Object.hasOwn(webhookTypes, entry.trigger_event)
    ? entry.trigger_event as Trigger : null;
  let host = "";
  if (typeof entry.api_url === "string") {
    try {
      const url = new URL(entry.api_url);
      if (url.protocol === "https:" || url.protocol === "http:") host = url.hostname;
    } catch {}
  }
  return {
    name: typeof entry.name === "string" ? entry.name.trim() : "",
    type,
    host,
    status: entry.enabled === true ? "Ativo" : entry.enabled === false ? "Desativado" : "Status não informado",
    method: entry.method === "GET" || entry.method === "POST" ? entry.method : "",
    format: entry.content_type === "json" ? "JSON" : entry.content_type === "formData" ? "Formulário" : "",
    component: typeof entry.component_id === "string" ? entry.component_id : "",
    pitch: typeof entry.pitch_seconds === "number" && Number.isFinite(entry.pitch_seconds) && entry.pitch_seconds > 0
      ? entry.pitch_seconds : null,
  };
}


export function vslWebhookDescription(type: unknown) {
  if (type === "lead_capture" || type === "click_component") return {
    title: webhookTypes[type].title,
    payload: "Nome, telefone, página, produto, origem de tráfego e identificador do componente quando disponível.",
  };
  if (type === "each_step") return { title: "A cada etapa", payload: "Gatilho disponível no cadastro. O envio não está ligado ao fluxo de etapas da VSL." };
  return { title: "Tipo não reconhecido", payload: "Consulte a configuração no editor da VSL." };
}
