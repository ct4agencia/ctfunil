"use client";

import { rankingVideoRange, useTempoVsl } from "@/lib/quiz/relogio-vsl";
import { useContext, useEffect, useRef, useState } from "react";
import { resolveLayerDestination } from "@/lib/quiz/layers/navigation";
import { designNumber, typographyStyles } from "@/lib/quiz/layers/design";
import { funnelFontClasses } from "./fonts";
import "./design.css";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { Funnel } from "@/lib/quiz/types";
import type { InleadStep, InleadDesign } from "@/lib/quiz/layers/types";
import { PreviewScrollContext } from "./PreviewScrollContext";
import "./sdb.css";
import { ComponentFrame } from "./ComponentFrame";
import { matchesDisplay, plainLabel, buttonDestination } from "@/lib/quiz/layers/component-settings";
import type { LayerAnswer, Layer } from "@/lib/quiz/layers/types";
import { fieldError, fieldKey } from "@/lib/quiz/layers/catalog";
import { trackStep, trackAnswer } from "@/lib/quiz/track";
import { initialSoniaState, soniaDestination, type SoniaState } from "@/lib/quiz/layers/sonia";
import { SONIA_REDIRECT } from "@/lib/quiz/layers/sonia-draft";
import { getSessionId, collectTrackingParams, fireMetaEvent } from "@/lib/tracking";
import { ScrollHint } from "../ui";
import { type StepCtx } from "../steps";
import { getPalette, paletteVars } from "@/lib/quiz/theme";
import { estiloPilulaPergunta } from "@/lib/quiz/resina";
// leva utm/xcod/sck da página para o checkout — os botões não são links, então
// a UTMify não os reescreve
import { wabaLinkTemplate, whatsappNumber } from "@/lib/quiz/wabas";
import { comRastreio } from "@/lib/quiz/rastreio";
import ResinaQuiz from "../ResinaQuiz";
import ResinaHero from "../ResinaHero";
import ResinaResultado from "../ResinaResultado";
import ResinaCaptura from "../ResinaCaptura";
import ResinaPosCaptura from "../ResinaPosCaptura";
import ResinaDiagnostico from "../ResinaDiagnostico";
import ResinaVSL from "../ResinaVSL";

/** Tira tags e entidades: o `ResinaQuiz` recebe texto puro, não HTML. */
const semHtml = (h?: string) =>
  String(h || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/**
 * Igual, mas PRESERVA as quebras de linha. A headline do hero é escrita em
 * linhas de tamanho parecido de propósito; o `\s+ → " "` do `semHtml` apagaria
 * exatamente isso e deixaria o navegador quebrar onde coubesse.
 */
const semHtmlMultilinha = (h?: string) =>
  String(h || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/[^\S\n]+/g, " ").replace(/ *\n */g, "\n").trim();
import type { RouletteStep } from "@/lib/quiz/types";
import dynamic from "next/dynamic";
import { Block, SliderHero, LayersEditContext, type LayersCtx, type LayersEdit } from "./blocks";

// Modo editor (drag & drop com dnd-kit) carregado SÓ no construtor — mantém o
// @dnd-kit + EditBlock fora do bundle do funil público.
const EditableBlockList = dynamic(() => import("./EditableBlocks").then((m) => m.EditableBlockList), { ssr: false });

// RouletteStepView vive no steps.tsx (1270 linhas: roleta/raspadinha/gauge/quiz
// inteiro). Só é usado em hero tipo "roleta" — lazy-load pra NÃO puxar o steps.tsx
// pro bundle dos funis sem roleta (a maioria).
const RouletteStepView = dynamic(() => import("../steps").then((m) => m.RouletteStepView), { ssr: false });

/**
 * Blocos-hero herdados do motor tipado. Ocupam a lâmina inteira e reaproveitam
 * os componentes de components/quiz/ — mesmo mecanismo da roleta, que já fazia
 * isso desde sempre. Todos em `dynamic`: funil que não usa o bloco não baixa
 * uma linha a mais (o steps.tsx sozinho tem 1270 linhas).
 */
const SoniaNumbers = dynamic(() => import("./SoniaNumbers"), { ssr: false });
const ScratchGrid = dynamic(() => import("../ScratchGrid"), { ssr: false });
const MeasureStepView = dynamic(() => import("../steps").then((m) => m.MeasureStepView), { ssr: false });
const GaugeStepView = dynamic(() => import("../steps").then((m) => m.GaugeStepView), { ssr: false });
const VslStepView = dynamic(() => import("../steps").then((m) => m.VslStepView), { ssr: false });
const ConfirmStepView = dynamic(() => import("../steps").then((m) => m.ConfirmStepView), { ssr: false });

/** Tipos de bloco que tomam a lâmina inteira (não empilham com outros). */
const HERO_TIPADO = new Set(["roulette", "slider", "scratch", "measure", "gauge", "vsl", "confirm", "sonia-numbers"]);

/**
 * Tipo que representa a lâmina no relatório. Bloco-hero manda (ele É a lâmina);
 * senão, o bloco mais significativo da pilha. Sem isso, `step_events.step_type`
 * recebia "layers" para tudo e não dava pra saber onde a lead parava por TIPO.
 */
const PESO_TIPO = ["options", "field", "embed", "video", "button", "loading", "carousel"];
function tipoDaLamina(s: InleadStep): string {
  const ls = (s.layers || []);
  const hero = ls.find((l) => HERO_TIPADO.has(l.type));
  if (hero) return hero.type;
  for (const t of PESO_TIPO) if (ls.some((l) => l.type === t)) return t;
  return "layers";
}

/** rem da string container "max-w-[34rem]". */
function containerMax(c?: string): string {
  const m = (c || "").match(/([\d.]+)rem/);
  return m ? `${m[1]}rem` : "34rem";
}
const ALIGN: Record<string, string> = {
  "justify-start": "flex-start", "justify-center": "center", "justify-end": "flex-end",
};

type LayersRunnerProps = { funnel: Funnel; geo?: { estado?: string; cidade?: string }; startIndex?: number; preview?: boolean; editor?: LayersEdit; localPreviewRedirect?: string; previewWidth?: number; simulateVideoTime?: boolean; configuredPreview?: boolean };

export default function LayersRunner(props: LayersRunnerProps) {
  const design: InleadDesign = props.funnel.settings?.design || {};
  return <div className={`ct-funnel-design contents ${funnelFontClasses}`} style={typographyStyles(design)}>
    <LayersContent {...props} />
  </div>;
}

export function LayersContent(props: LayersRunnerProps) {
  const allSteps = props.funnel.steps as unknown as InleadStep[];
  const steps = props.preview ? allSteps : allSteps.filter(step => !step.disabled);
  if (!steps.length) {
    return <section className="p-6 text-center" role="status">
      {props.preview ? "Adicione uma etapa para visualizar a página." : "Esta página está indisponível."}
    </section>;
  }
  return <LayerStages {...props} steps={steps} />;
}

function LayerStages({ funnel, steps, geo, startIndex = 0, preview = false, editor, localPreviewRedirect, previewWidth, simulateVideoTime = false, configuredPreview = false }: LayersRunnerProps & { steps: InleadStep[] }) {
  const previewScroll = useContext(PreviewScrollContext);
  const prefersReducedMotion = useReducedMotion();
  const reducePreviewMotion = preview && prefersReducedMotion;
  // Explicit local lab opt-in. Keep every tracking/capture preview guard active.
  const canPreviewRedirect = () => preview && process.env.NODE_ENV === "development" && typeof window !== "undefined"
    && ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname) && window.location.pathname === "/lab/sonia"
    && localPreviewRedirect === SONIA_REDIRECT;
  const allowedPreviewRedirect = canPreviewRedirect() ? SONIA_REDIRECT : undefined;
  const globalDesign = (funnel.settings?.design as InleadDesign) || {};
  const total = steps.length;
  // Setinha "role pra baixo". Nasce LIGADA; o Design define o global e cada
  // lâmina pode sobrescrever (mesmo headerOverride de logo/progresso/voltar).
  const scrollHintGlobal =
    ((funnel.settings as { header?: Record<string, boolean> })?.header || {}).show_scroll_hint !== false;

  const [activeIndex, setIdx] = useState(startIndex);
  const idx = Number.isInteger(activeIndex) ? Math.max(0, Math.min(activeIndex, total - 1)) : 0;
  const previousPreviewStage = useRef(idx);
  const [requestedVideoSeconds, setVideoSeconds] = useState(0);
  const [previewDesktop, setPreviewDesktop] = useState<boolean>();
  useEffect(() => {
    if (!preview || !simulateVideoTime || previewWidth != null) return;
    const desktop = window.matchMedia("(min-width: 768px)");
    const update = () => setPreviewDesktop(desktop.matches);
    update();
    desktop.addEventListener("change", update);
    return () => desktop.removeEventListener("change", update);
  }, [preview, previewWidth, simulateVideoTime]);
  const history = useRef<number[]>([]);
  const [canBack, setCanBack] = useState(false);

  /**
   * PRIMEIRA pintura não anima — as trocas de lâmina continuam animando.
   *
   * O `motion.div` da lâmina usava `initial={{ opacity: 0, y: 14 }}` sempre. A
   * doc do motion (motion.dev/docs/react-motion-component) é explícita: "motion
   * components are fully compatible with server-side rendering, meaning the
   * INITIAL STATE of the component will be reflected in the server-generated
   * output". Ou seja, o funil inteiro era servido com `opacity: 0` e só ficava
   * visível quando o JS hidratava e rodava a animação de 0,28 s.
   *
   * Medido em produção (cdb-01, Pixel 7 / 4G lento / CPU 4x, visita fria):
   * o HTML chegava em 37 ms com todo o conteúdo dentro, e o LCP só marcava aos
   * 9.860 ms. O navegador tinha os pixels e estava proibido de pintá-los.
   *
   * `initial={false}` faz o servidor emitir direto o estado de `animate` — a
   * mesma doc: "`initial` can be set as `false` to disable the enter animation
   * and initially render as the values found in `animate`".
   *
   * Por que uma ref e não `idx === 0`: com `idx === 0` a lâmina 1 perderia a
   * animação para SEMPRE, inclusive ao voltar para ela no meio do funil. A ref
   * marca só o primeiro render — e como ela é lida durante o render e só muda
   * no efeito, servidor e hidratação enxergam o MESMO valor (`true`), então não
   * há divergência de hidratação.
   */
  const primeiroPaint = useRef(true);
  useEffect(() => { primeiroPaint.current = false; }, []);
  const [name, setName] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  // Mesmo lifetime de fields/history: voltar a uma lâmina não perde seleção.
  // Chave inclui configuração para uma edição X/Y não herdar estado incompatível.
  const [answers, setAnswers] = useState<Record<string, LayerAnswer>>({});
  const sdbFeedback = funnel.settings?.sdbScoreFeedback === true;
  const [earned, setEarned] = useState<{ points: number; id: number }>();
  const scoreAudio = useRef<HTMLAudioElement>(null);
  const totalScore = Object.values(answers).reduce((sum, answer) => sum + answer.points, 0);
  useEffect(() => {
    if (!earned) return;
    const timeout = window.setTimeout(() => setEarned(undefined), 3000);
    return () => window.clearTimeout(timeout);
  }, [earned]);
  const [selectionError, setSelectionError] = useState("");
  const [previewNavigationNotice, setPreviewNavigationNotice] = useState("");
  const [soniaStates, setSoniaStates] = useState<Record<string, SoniaState>>({});
  const [submitting, setSubmitting] = useState(false);

  const step = steps[idx];
  const dockedButton = sdbFeedback && idx > 0 ? step?.layers?.findLast(layer =>
    layer.type === "button" && !layer.content.imageSrc && !layer.design?.hidden &&
    matchesDisplay(layer, answers, fields) &&
    !(layer.display?.device === "mobile" && (previewWidth ?? 0) >= 768) &&
    !(layer.display?.device === "desktop" && previewWidth != null && previewWidth < 768)
  ) : undefined;
  const importedLayout = step?.layers?.some(layer => layer.type === "html" && layer.content.importedDesign && !layer.design?.hidden);
  const isDesktopPreview = previewWidth == null ? previewDesktop : previewWidth >= 768;
  const presetVsl = (globalDesign as { presetTelas?: string }).presetTelas === "resina" &&
    (step as { tela?: string } | undefined)?.tela === "vsl";
  const resultClock = useTempoVsl(configuredPreview && presetVsl, true);
  const videoLimit = preview && simulateVideoTime ? Math.max(0, ...(step?.layers ?? [])
    .flatMap(layer => {
      if (layer.design?.hidden || !matchesDisplay(layer, answers, fields)) return [];
      if ((layer.display?.device === "desktop" && isDesktopPreview === false) ||
          (layer.display?.device === "mobile" && isDesktopPreview === true)) return [];
      if (layer.type === "ranking") return [rankingVideoRange(layer.content.revealAt, layer.content.fimEm).end];
      if (layer.type === "disclaimer") {
        return [Number(layer.content.revealAt), Number(layer.content.vagasFimEm)];
      }
      const timedLayer = layer.type === "button" || layer.type === "text" || layer.type === "image";
      if (timedLayer && (layer.content.revealClock === "video" || (presetVsl && layer.type === "button"))) {
        return [Number(layer.content.revealAt)];
      }
      return [];
    })
    .filter(Number.isFinite)) : 0;
  const videoMax = Math.ceil(videoLimit);
  const videoSeconds = Math.min(requestedVideoSeconds, videoMax);
  const stageTypography = step?.design || {};
  const design: InleadDesign = { ...globalDesign };
  for (const key of ['featuredFont','contentFont','titleSize','contentSize','titleColor','contentColor','titleWeight','contentWeight','titleLineHeight','contentLineHeight'] as const) {
    if (stageTypography[key] != null) Object.assign(design, { [key]: stageTypography[key] });
  }
  // override por lâmina vence o global; ausente nos dois = ligada
  const scrollHintLigado = (() => {
    const ov = (step?.headerOverride || {}) as Record<string, boolean | undefined>;
    return ov.show_scroll_hint !== undefined ? !!ov.show_scroll_hint : scrollHintGlobal;
  })();

  useEffect(() => {
    // tipo REAL da lâmina, não a string fixa "layers". Enquanto ia "layers"
    // para tudo, qualquer relatório por tipo de lâmina era inútil neste motor
    // (que é o de 12 dos 18 funis). Só afeta eventos NOVOS.
    if (!preview) trackStep(funnel.slug, idx, step.id, tipoDaLamina(step));
    const scrollContainer = previewScroll?.current;
    (scrollContainer ?? window).scrollTo({ top: 0, behavior: "instant" });
    if (previousPreviewStage.current !== idx) scrollContainer?.focus({ preventScroll: true });
    previousPreviewStage.current = idx;
  }, [idx]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (n: number) => {
    if (n < 0 || n >= total || n === idx) return;
    history.current.push(idx);
    setCanBack(true);
    setSelectionError("");
    setPreviewNavigationNotice("");
    setVideoSeconds(0);
    setIdx(n);
  };
  const navigate = (dest?: string, exactUrl = false) => {
    const resolved = resolveLayerDestination(steps, idx, dest);
    /* Destino EXTERNO leva o rastreio junto. Os botões do funil são <button>,
       não <a> — a UTMify só reescreve links, então aqui ela não tinha o que
       reescrever e a pessoa chegava na Hotmart com a URL nua. Sem os
       parâmetros, a venda chega sem dono. */
    if (resolved.extern && dest) {
      if (preview) {
        setPreviewNavigationNotice("No funil publicado, esta ação abre o destino externo configurado.");
      } else {
        const whatsapp = wabaLinkTemplate(dest);
        if (whatsapp) {
          const instance = new URLSearchParams(window.location.search).get("waba") ?? "";
          const fallback = () => setPreviewNavigationNotice("Volte à conversa original no WhatsApp e envie a mensagem exibida abaixo do botão.");
          if (!instance) { fallback(); return; }
          void fetch("/api/waba?" + new URLSearchParams({ instance }))
            .then(async response => {
              if (!response.ok) { fallback(); return; }
              const { phone } = await response.json();
              const number = typeof phone === "string" && whatsappNumber(phone);
              if (!number) { fallback(); return; }
              whatsapp.pathname = "/" + number;
              window.location.assign(whatsapp.href);
            })
            .catch(fallback);
          return;
        }
        let destination = dest;
        if (sdbFeedback) {
          const url = new URL(destination);
          if (url.origin === "https://clubedasbolsas6.com.br" && url.pathname === "/sdb03-ca5/") {
            const raw = fields.telefone || fields.whatsapp || "";
            const digits = raw.replace(/\D/g, "");
            const national = /^55\d{10,11}$/.test(digits) ? digits.slice(2) : digits;
            if (national.length >= 10) url.searchParams.set("telefone", "55" + national);
            const firstName = (fields.nome || name).trim().split(/\s+/)[0];
            if (firstName) url.searchParams.set("nome", firstName);
            destination = url.href;
          }
        }
        window.location.assign(exactUrl ? destination : comRastreio(destination));
      }
      return;
    }
    if (resolved.to) go(steps.findIndex(s => s.id === resolved.to));
  };
  const back = () => {
    const prev = history.current.pop();
    if (prev != null) {
      setPreviewNavigationNotice("");
      setVideoSeconds(0);
      setIdx(prev);
      setCanBack(history.current.length > 0);
    }
  };

  const hasFields = (step.layers || []).some((l) => l.type === "field");

  // A3: reenvia leads que falharam num envio anterior (ao montar o funil)
  useEffect(() => {
    if (preview) return;
    let pend: unknown[] = [];
    try { pend = JSON.parse(localStorage.getItem("ctf_pending_leads") || "[]"); } catch { pend = []; }
    if (!Array.isArray(pend) || !pend.length) return;
    Promise.allSettled(
      pend.map((p) => fetch("/api/funnel-lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) }).then((r) => (r.ok ? null : Promise.reject(new Error("fail"))))),
    ).then((res) => {
      const still = pend.filter((_, i) => res[i].status !== "fulfilled");
      try { localStorage.setItem("ctf_pending_leads", JSON.stringify(still)); } catch { /* noop */ }
    });
  }, [preview]);

  /**
   * `direto` existe para quem tem os valores em mãos e não os guardou no estado
   * — é o caso da tela de captura da referência, que mantém nome e telefone
   * localmente. Sem isso, `setFields(...)` seguido de `submitFields()` no mesmo
   * tique enviaria o estado ANTERIOR, e o lead entraria vazio.
   */
  const submitFields = async (direto?: { nome?: string; telefone?: string }, destination?: string) => {
    if (submitting) return;
    const fls = (step.layers || []).filter((l) => l.type === "field" && !l.design?.hidden && matchesDisplay(l, answers, fields) && (l.display?.device !== "mobile" || (previewWidth ?? window.innerWidth) < 768) && (l.display?.device !== "desktop" || (previewWidth ?? window.innerWidth) >= 768));
    const keyOf = (l?: typeof fls[number]) => (l ? (l.content.name || l.content.id || "") : "");
    const PHONE_RE = /tel|whats|phone|celular|wpp|fone/i;
    const EMAIL_RE = /e-?mail/i;
    const phoneL = fls.find((l) => l.content.type === "phone" || l.content.mask === "phone_br" || PHONE_RE.test(l.content.name || ""));
    const emailL = fls.find((l) => l.content.type === "email" || EMAIL_RE.test(l.content.name || ""));
    const nameL = fls.find((l) => l !== phoneL && l !== emailL && (l.content.type === "text" || l.content.type == null));

    // A2: telefone guardado LIMPO (só dígitos). A máscara fica só na tela.
    const phone = (direto?.telefone ?? (phoneL ? (fields[keyOf(phoneL)] || "") : (fields["telefone"] || fields["whatsapp"] || ""))).replace(/\D/g, "");
    const nome = direto?.nome || (nameL ? fields[keyOf(nameL)] : "") || name || "";
    const email = emailL ? (fields[keyOf(emailL)] || "") : "";

    for (const field of fls) {
      const value = direto && field === nameL ? nome : direto && field === phoneL ? phone : fields[fieldKey(field)] || '';
      const error = fieldError(field, value);
      if (error) { setSelectionError(error); return; }
    }
    // Capturas especializadas mantêm sua validação de contato.
    // Nome e telefone são OBRIGATÓRIOS. A guarda vale quando a lâmina tem o
    // bloco correspondente OU quando os valores vieram por `direto` — a tela de
    // captura da referência não usa blocos `field`, e sem esta segunda condição
    // ela contornaria a validação e gravaria lead pela metade.
    if ((direto || nameL?.content.required) && nome.trim().length < 2) {
      alert("Por favor, preencha seu nome 🙂");
      return;
    }
    if ((direto || phoneL?.content.required || phone) && phone.length < 10) {
      alert("Confere seu número de Whatsapp com DDD 🙂");
      return;
    }
    setSelectionError('');
    const btn = (step.layers || []).find(l => l.type === 'button');
    const nextDestination = destination || (btn ? buttonDestination(btn) : undefined) || 'next';
    if (preview || funnel.settings?.captureWithoutLead || (!nome && !phone && !email && !fls.some(layer => fields[fieldKey(layer)]))) { navigate(nextDestination); return; }
    setSubmitting(true);
    const payload = {
      funnelSlug: funnel.slug,
      name: nome,
      phone,
      email: email || undefined,
      componentId: "captura",
      answers: fls.map(layer => ({ id: layer.id, name: fieldKey(layer), question: String(layer.content.title || layer.title || fieldKey(layer)), value: direto && layer === nameL ? nome : direto && layer === phoneL ? phone : fields[fieldKey(layer)] || '' })),
      session_id: `${getSessionId()}::${funnel.slug}`,
      estado: geo?.estado || "",
      cidade: geo?.cidade || "",
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      screen: `${window.screen.width}x${window.screen.height}`,
      platform: navigator.platform,
      user_agent: navigator.userAgent,
      tracking: collectTrackingParams() as unknown as Record<string, string>,
    };
    let ok = false;
    try {
      const res = await fetch("/api/funnel-lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      ok = res.ok;
    } catch { ok = false; }

    if (ok) {
      // C1: avisa a Meta da conversão (esse era o evento que NUNCA disparava no motor layers)
      if (phone) fireMetaEvent("Lead", { content_name: "lead_capture" });
    } else {
      // A3: NÃO perde o lead — guarda pra reenviar na próxima navegação
      try {
        const pend = JSON.parse(localStorage.getItem("ctf_pending_leads") || "[]");
        pend.push(payload);
        localStorage.setItem("ctf_pending_leads", JSON.stringify(pend.slice(-20)));
      } catch { /* noop */ }
    }
    setSubmitting(false);
    navigate(nextDestination);
  };

  const ctx: LayersCtx = {
    design, name, setName,
    fields, setField: (k, v) => setFields((p) => ({ ...p, [k]: v })),
    estado: geo?.estado, cidade: geo?.cidade,
    funnelSlug: funnel.slug, stepId: step.id, preview, configuredPreview,
    previewVideoSeconds: videoLimit > 0 ? videoSeconds : undefined,
    hasFields, submitting, submitFields: destination => submitFields(undefined, destination),
    previewWidth, answers, sdbFeedback, sdbDockedButton: dockedButton?.id, setAnswer: (id, answer) => {
      const gain = answer.points - (answers[id]?.points ?? 0);
      if (sdbFeedback && gain > 0) {
        setEarned({ points: gain, id: performance.now() });
        const audio = scoreAudio.current;
        if (audio) {
          if (audio.readyState) audio.currentTime = 0;
          void audio.play().catch(() => {});
        }
      }
      setAnswers(previous => ({ ...previous, [id]: answer }));
      setSelectionError("");
    },
    missingPreviewDestination: preview && !editor && !hasFields
      && !step.layers.some(layer => layer.type === "options" && layer.content.awaitSubmit && !layer.content.multiple)
      ? destination => {
          const target = resolveLayerDestination(steps, idx, destination);
          return !target.to && !target.extern;
        }
      : undefined,
    continueFrom: (button: Layer, destination?: string) => {
      const visible = (layer: Layer) => !layer.design?.hidden && matchesDisplay(layer, answers, fields)
        && (layer.display?.device !== "mobile" || (previewWidth != null ? previewWidth < 768 : window.matchMedia("(max-width: 767px)").matches))
        && (layer.display?.device !== "desktop" || (previewWidth != null ? previewWidth >= 768 : window.matchMedia("(min-width: 768px)").matches));
      const questions = step.layers.filter(layer => layer.type === "options" && visible(layer));
      if (questions.some(layer => layer.content.required && !answers[layer.id]?.optionIds.length)) {
        setSelectionError("Selecione uma resposta para continuar."); return;
      }
      let chosenDestination = destination;
      for (const layer of questions) {
        const answer = answers[layer.id];
        if (!answer) continue;
        if (layer.content.awaitSubmit || layer.content.multiple) {
          if (!preview) trackAnswer(funnel.slug, layer.id, plainLabel(layer.content.introduction) || step.title, answer.values.join(", "));
          if (!layer.content.multiple && answer.destination && answer.destination !== "next") chosenDestination = answer.destination;
        }
      }
      if (step.layers.some(layer => layer.type === "field" && visible(layer))) { void submitFields(undefined, chosenDestination); return; }
      if (!preview && /^https?:\/\//i.test(chosenDestination || "")) fireMetaEvent("InitiateCheckout", { content_name: button.webhookKey || button.id, sub_id: button.subId });
      navigate(chosenDestination);
    },
    navigate,
    // guarda de preview: sem isso, editar/testar no construtor gravava resposta
    // real em quiz_answers e contaminava a aba Resultados.
    trackAnswer: (stepId, q, a) => { if (!preview) trackAnswer(funnel.slug, stepId, q, a); },
  };

  const stageImage = step.design?.backgroundImage?.src;
  const bgImg = stageImage || (design.backgroundType === "image" ? design.backgroundImage?.src : null);
  const bgOpacity = designNumber(stageImage ? step.design?.backgroundOpacity : design.backgroundOpacity, 100, 0, 100) / 100;
  // ajuste do fundo: cover (tela inteira) | none (original) | contain (adequar) | fill (esticar)
  const bgFit = ({ cover: "cover", auto: "none", contain: "contain", fill: "fill" } as const)[(stageImage ? step.design?.backgroundSize : design.backgroundSize) || "cover"] || "cover";
  const bgPos = (stageImage ? step.design?.backgroundPosition : design.backgroundPosition) || "center";
  const pageBg = step.design?.backgroundColor || design.backgroundColor || "#ffffff";
  const question = step.title || "";

  // ── Heros TIPADOS (roleta/slider) — reaproveitam os StepView do motor antigo ──
  // Renderizam em tela cheia com as CSS-vars de paleta. Roleta = fundo escuro;
  // slider = fundo claro (combina com o resto do funil inlead).
  const sdbQuestion = sdbFeedback && step.layers.some(layer => layer.type === "options" && !layer.design?.hidden);
  const camadas = (step.layers || []).filter((layer, index) => !layer.design?.hidden && !(sdbFeedback && (
    ((sdbQuestion || idx === 0) && index === 0 && layer.type === "clear" && !layer.content.linha) ||
    layer.type === "notification" && String(layer.content.text || "").includes("Você ganhou +")
    || layer.type === "alert" && String(layer.content.text || "").includes("Sua pontuação é:")
  )));
  const iHero = camadas.findIndex((l) => HERO_TIPADO.has(l.type));
  const hero = iHero >= 0 ? camadas[iHero] : undefined;
  /* Os blocos IRMÃOS do hero. Este ramo desenhava só o hero e descartava o
     resto em silêncio: adicionar um "Check ✓" na lâmina da roleta o mostrava em
     "Blocos desta lâmina" e não o desenhava em lugar nenhum.
     A ordem da lista decide o lugar — antes do hero fica em cima, depois fica
     embaixo, como em qualquer outra lâmina. */
  const acimaDoHero = iHero > 0 ? camadas.slice(0, iHero) : [];
  const abaixoDoHero = iHero >= 0 ? camadas.slice(iHero + 1) : [];
  const videoControls = videoLimit > 0 && <section aria-label="Simulação do tempo da VSL" className="ct-workspace border-b border-ct-line bg-ct-surface px-4 py-3 text-sm text-ct-ink">
      <div className="mx-auto grid max-w-md gap-2">
        <p className="font-semibold">Tempo simulado do vídeo</p>
        <p className="text-xs text-ct-dim">Use este relógio para testar quando os elementos aparecem. A reprodução do vídeo tem um relógio próprio.</p>
        <div className="flex flex-wrap items-center gap-3">
          <input className="min-w-24 flex-1 accent-ct-action" type="range" min={0} max={videoMax} step={1}
            value={videoSeconds} onChange={event => setVideoSeconds(event.currentTarget.valueAsNumber)}
            aria-label="Tempo simulado do vídeo" aria-valuetext={`${videoSeconds} segundos`} />
          <label className="flex items-center gap-2 text-xs text-ct-dim">
            <input className="min-h-11 w-20 rounded-lg border border-ct-line bg-ct-raised px-2 text-sm text-ct-ink"
              type="number" min={0} max={videoMax} step={1} inputMode="numeric"
              aria-label="Tempo simulado em segundos" value={videoSeconds}
              onChange={event => {
                const seconds = event.currentTarget.valueAsNumber;
                setVideoSeconds(Number.isFinite(seconds) ? Math.min(videoMax, Math.max(0, Math.trunc(seconds))) : 0);
              }} />
            s
          </label>
          <button type="button" className="ct-confirm-cancel min-h-11 rounded-lg px-3 text-xs font-semibold"
            onClick={() => setVideoSeconds(0)}>Reiniciar simulação</button>
        </div>
      </div>
    </section>;
  if (hero) {
    if (hero.type === "sonia-numbers") {
      const key = JSON.stringify([step.id, hero.id, hero.content.numeroX ?? 42, hero.content.numeroY ?? 17]);
      const state = soniaStates[key] ?? initialSoniaState;
      return <>{videoControls}<div style={{ background: "#06152E", color: "#F7F2E8" }}>
        {acimaDoHero.length ? <div className="mx-auto w-full max-w-[492px] px-4 pt-6">{acimaDoHero.map((l, i) => <Block key={l.id} layer={l} ctx={ctx} question={question} indice={i} />)}</div> : null}
        <ComponentFrame key={hero.id} layer={hero} answers={answers} fields={fields} editing={!!editor} viewportWidth={previewWidth}><SoniaNumbers key={key} config={hero.content} state={state}
        setState={(update) => setSoniaStates((prev) => ({ ...prev, [key]: typeof update === "function" ? update(prev[key] ?? initialSoniaState) : update }))}
        preview={preview} destination={soniaDestination(hero.content.destination, steps, idx)}
        allowExternalNavigation={!!allowedPreviewRedirect && hero.content.destination === allowedPreviewRedirect}
        navigate={(destination) => {
          if (!state.selected) return;
          // Only SoniaNumbers continuation receives this permission, never ctx.
          if (canPreviewRedirect() && destination === allowedPreviewRedirect && hero.content.destination === allowedPreviewRedirect) {
            window.location.assign(destination);
            return;
          }
          navigate(destination, true);
        }} back={canBack ? back : undefined}
        trackSelection={(value) => ctx.trackAnswer(step.id, "Seleção de número", value)} /></ComponentFrame>
        {abaixoDoHero.length ? <div className="mx-auto w-full max-w-[492px] px-4 pb-8">{abaixoDoHero.map((l, i) => <Block key={l.id} layer={l} ctx={ctx} question={question} indice={acimaDoHero.length + 1 + i} />)}</div> : null}
      </div></>;
    }
    const palette = getPalette(funnel.paletteId);
    // SLIDER hero: layout dedicado (foto full-bleed no rodapé + gradiente, botão acima).
    if (hero.type === "slider") {
      return <>
        {videoControls}
        {acimaDoHero.length > 0 && <div className="px-5 py-6" style={{ background: pageBg, color: design.contentColor || "#000" }}>
          {acimaDoHero.map((layer, index) => <Block key={layer.id} layer={layer} ctx={ctx} question={question} indice={index} />)}
        </div>}
        <ComponentFrame key={hero.id} layer={hero} answers={answers} fields={fields} editing={!!editor} viewportWidth={previewWidth}>
          <SliderHero step={hero.content} ctx={ctx} theme={design.themeColor || palette.primary || "#ea580c"} bgColor={pageBg} />
        </ComponentFrame>
        {abaixoDoHero.length > 0 && <div className="px-5 py-6" style={{ background: pageBg, color: design.contentColor || "#000" }}>
          {abaixoDoHero.map((layer, index) => <Block key={layer.id} layer={layer} ctx={ctx} question={question} indice={acimaDoHero.length + 1 + index} />)}
        </div>}
      </>;
    }
    const stepCtx: StepCtx = {
      ...ctx,
      // `preview` da prop (era `false` fixo): no construtor o hero de roleta
      // gravava resposta REAL em quiz_answers a cada teste interno.
      name, setName, advance: () => navigate("next"),
      funnelSlug: funnel.slug, palette, preview,
      estado: geo?.estado, cidade: geo?.cidade,
    };

    // Só a roleta tem fundo escuro próprio; os demais herdam o design do funil.
    const escuro = hero.type === "roulette";
    const fundo = (hero.content.background as string) ||
      (escuro ? "radial-gradient(120% 80% at 50% 35%, #2a1d4d 0%, #150f29 55%, #0a0a1a 100%)" : pageBg);

    // O `content` destes blocos É o Step tipado — mesmo contrato que a roleta
    // já usava. Por isso reaproveitamos os StepView em vez de reimplementar.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const conteudo = hero.content as any;

    // Enquadramento e aparência vinham sendo DESCARTADOS aqui. O motor tipado
    // trata os dois desde sempre (QuizRunner:120-134); este ramo nasceu depois e
    // não herdou o tratamento, então a MESMA lâmina ficava certa num motor e
    // errada no outro.
    //
    // Fundo de imagem sem enquadramento: o CSS assume `auto` + `repeat` e a arte
    // vira mosaico — a foto 9:16 do prêmio da Sônia se repetia na tela.
    // `appearance`: sem as variáveis, o título perde a cor configurada e some
    // contra um fundo escuro.
    const fundoEhImagem = /\burl\(/i.test(fundo);
    const ap = conteudo.appearance as
      | { align?: string; titleSize?: number; titleWeight?: number | string; titleColor?: string }
      | undefined;
    return (
      <>{videoControls}<div
        className="relative flex min-h-[100dvh] flex-col overflow-x-hidden"
        style={{
          ...paletteVars(palette),
          ...(escuro ? { ["--q-bg"]: "#160a22", ["--q-text"]: "#ffffff", ["--q-text-muted"]: "rgba(255,255,255,.72)" } : {}),
          ...(ap?.align ? { ["--q-title-align"]: ap.align } : {}),
          ...(ap?.titleSize ? { ["--q-title-size"]: `${ap.titleSize}px` } : {}),
          ...(ap?.titleWeight ? { ["--q-title-weight"]: String(ap.titleWeight) } : {}),
          ...(ap?.titleColor ? { ["--q-title-color"]: ap.titleColor } : {}),
          background: fundo,
          ...(fundoEhImagem
            ? {
                backgroundSize: (conteudo.bgSize as string) ?? "cover",
                backgroundPosition: (conteudo.bgPosition as string) ?? "center",
                backgroundRepeat: "no-repeat",
              }
            : {}),
          color: escuro ? "#ffffff" : (design.contentColor || "#000"),
        } as React.CSSProperties}
      >
        <main className="flex flex-1 flex-col">
          {acimaDoHero.length ? (
            <div className="w-full px-5 pt-6">
              {acimaDoHero.map((l, i) => (
                <Block key={l.id} layer={l} ctx={ctx} question={question} indice={i} />
              ))}
            </div>
          ) : null}
          <ComponentFrame key={hero.id} layer={hero} answers={answers} fields={fields} editing={!!editor} viewportWidth={previewWidth}>{hero.type === "roulette" ? <RouletteStepView step={conteudo as RouletteStep} ctx={stepCtx} />
            : hero.type === "scratch" ? <ScratchGrid step={conteudo} ctx={stepCtx} />
              : hero.type === "measure" ? <MeasureStepView step={conteudo} ctx={stepCtx} />
                : hero.type === "gauge" ? <GaugeStepView step={conteudo} ctx={stepCtx} />
                  : hero.type === "vsl" ? <VslStepView step={conteudo} ctx={stepCtx} />
                    : hero.type === "confirm" ? <ConfirmStepView step={conteudo} ctx={stepCtx} />
                      : null}</ComponentFrame>
          {abaixoDoHero.length ? (
            <div className="w-full px-5 pb-8 pt-4">
              {abaixoDoHero.map((l, i) => (
                <Block key={l.id} layer={l} ctx={ctx} question={question} indice={acimaDoHero.length + 1 + i} />
              ))}
            </div>
          ) : null}
        </main>
        <ScrollHint dep={idx} enabled={!sdbFeedback && scrollHintLigado} />
      </div></>
    );
  }

  return (
    <LayersEditContext.Provider value={editor ?? null}>
    {videoControls}
    <div className={`relative flex min-h-[100dvh] flex-col overflow-x-clip ${sdbFeedback ? "sdb-funnel" : ""}`} style={{
      ...typographyStyles(design), backgroundColor: pageBg, color: design.contentColor || "#000",
      ...(sdbFeedback ? { fontFamily: undefined, "--funnel-title-font": "inherit", "--sdb-bg": pageBg, "--sdb-ink": design.contentColor || "#3A2522", "--sdb-accent": design.themeColor || "#A85A55" } as React.CSSProperties : {}),
      backgroundImage: !step.design?.backgroundColor && !stageImage && design.backgroundType === "gradient"
        ? `linear-gradient(${designNumber(design.gradientAngle,135,0,360)}deg,${pageBg},${design.gradientColor || "#e1eef8"})`
        : !stageImage && design.backgroundType === "effect" ? `radial-gradient(${design.themeColor || "#ea580c"} 1px, transparent 1px)` : undefined,
      backgroundSize: design.backgroundType === "effect" && !stageImage ? "22px 22px" : undefined,
    }}>
      {!stageImage && design.backgroundType === "video" && design.backgroundVideo && <video
        className="ct-funnel-background-video pointer-events-none absolute inset-0 h-full w-full object-cover"
        src={design.backgroundVideo} autoPlay muted loop playsInline preload="metadata" aria-hidden="true"
        style={{ opacity: designNumber(design.backgroundOpacity,100,0,100)/100 }} />}
      <style>{`
        .lyr-html{line-height:1.45;overflow-wrap:break-word}
        .lyr-html p{margin:0}
        .lyr-html p+p,.lyr-html p+ul,.lyr-html p+ol,.lyr-html ul+p,.lyr-html h1+p,.lyr-html h2+p,.lyr-html h3+p{margin-top:.75rem}
        .lyr-html h1{font-size:2em}
        .lyr-html h2{font-size:1.5em}
        .lyr-html h3{font-size:1.17em}
        .lyr-html h1,.lyr-html h2,.lyr-html h3{margin:0;line-height:1.15;font-weight:700}
        .lyr-html .ql-size-huge{font-size:2.5em;line-height:1}
        .lyr-html .ql-size-large{font-size:1.5em}
        .lyr-html .ql-size-small{font-size:.75em}
        .lyr-html .ql-align-center{text-align:center}
        .lyr-html .ql-align-right{text-align:right}
        .lyr-html .ql-align-justify{text-align:justify}
        .lyr-html strong{font-weight:700}
        .lyr-html em{font-style:italic}
        .lyr-html u{text-decoration:underline}
        .lyr-html p{margin:0}
        .lyr-html font{line-height:1.05}
        .lyr-html p br{display:block;content:"";height:0;padding-bottom:.5rem;margin-bottom:.5rem}
        .lyr-html a{color:${design.themeColor || "#ea580c"};text-decoration:underline}
      `}</style>

      {/* fundo personalizado da lâmina */}
      {bgImg ? (
        // Na PRIMEIRA lâmina esta imagem é o elemento LCP — medido no cdb-01,
        // onde ela sozinha responde por ~4 s do carregamento. `fetchPriority
        // high` tira ela da fila comum; `eager` impede que algum heurístico do
        // navegador a trate como abaixo da dobra. Nas demais lâminas o padrão
        // continua, porque ali ela não bloqueia nada.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={bgImg}
          alt=""
          fetchPriority={idx === 0 ? "high" : "auto"}
          loading={idx === 0 ? "eager" : "lazy"}
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full"
          style={{ opacity: bgOpacity, objectFit: bgFit, objectPosition: bgPos }}
        />
      ) : null}

      {sdbFeedback ? <audio ref={scoreAudio} src="https://ctfunil.vercel.app/sdb-claude/snd/pontos.mp3" preload="auto" playsInline /> : null}
      {/* header GLOBAL (settings.header): logo + progresso + voltar.
          Aparece em TODAS as lâminas exceto o HERO (idx 0) e a VSL (lâmina com vídeo). */}
      {sdbFeedback ? (() => {
        const sections = [steps.slice(0, 5), steps.slice(5, 8), steps.slice(8, 12), steps.slice(12)];
        const widths = sections.map((section, index) => {
          const start = [0, 5, 8, 12][index];
          return section.length ? Math.max(0, Math.min(100, (idx - start + 1) * 100 / section.length)) : 0;
        });
        const showScore = hasFields || camadas.some(layer => layer.type === "options");
        return <header className="sdb-header" style={{ background: pageBg }}>
          <div className="sdb-header-inner">
            <div className="sdb-progress" role="progressbar" aria-label="Progresso do funil"
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((idx + 1) * 100 / total)}>
              {widths.map((width, i) => <span key={i}><i style={{ width: `${width}%` }} /></span>)}
            </div>
            {showScore ? <div className="sdb-points">
              <div className="sdb-points-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/sdb-claude/img/thiings/star.webp" alt="" />
                <span>Sua pontuação<strong key={totalScore} data-earned={totalScore > 0}>{totalScore} pontos</strong></span>
              </div>
              <div role="status" aria-live="polite">
                {earned ? <div key={earned.id} className="sdb-points-card" data-reward="">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/sdb-claude/img/thiings/sparkle.webp" alt="" />
                  <span>Você ganhou<strong>+{earned.points} pontos</strong></span>
                </div> : null}
              </div>
            </div> : null}
          </div>
        </header>;
      })() : (() => {
        const g = ((funnel.settings as { header?: Record<string, boolean> })?.header || {}) as Record<string, boolean | undefined>;
        const ov = (step.headerOverride || {}) as Record<string, boolean | undefined>;
        const eff = (k: string) => (ov[k] !== undefined ? ov[k] : g[k]) || false;
        const hdr = { show_logo: eff("show_logo"), show_progress: eff("show_progress"), show_back: eff("show_back") };
        const hasOverride = ["show_logo", "show_progress", "show_back", "go_to_top"].some((k) => ov[k] !== undefined);
        const isVslStep = (step.layers || []).some((l) => l.type === "embed" || l.type === "video");
        if (idx === 0) return null;                  // hero nunca tem header
        /* As telas do preset "resina" desenham o próprio cabeçalho — voltar em
           chevron, pílula "Pergunta X de Y" — dentro do componente. Com o header
           global por cima, o visitante via os dois: dois "Voltar" e duas
           pílulas, uma acima da barra e outra abaixo. Quem tem tela própria não
           recebe header global. */
        const telaPropria = (step as { tela?: string }).tela
          || (step.layers || []).some((l) => l.type === "options" && l.design?.preset === "resina");
        if ((design as { presetTelas?: string }).presetTelas === "resina" && telaPropria) return null;
        if (isVslStep && !hasOverride) return null;   // VSL sem header por padrão (salvo override por lâmina)
        if (!hdr.show_logo && !hdr.show_progress && !hdr.show_back) return null;
        return (
          <header className="relative z-10 mx-auto flex w-full flex-col items-center gap-2 px-5 pt-5" style={{ maxWidth: containerMax(design.container),
            ...(design.header?.progress === "fixed" ? { position: "sticky", top: 0, background: pageBg, paddingBottom: 12 } : {}) }}>
            {hdr.show_back && canBack ? <button onClick={back} className="self-start text-sm opacity-60">← Voltar</button> : null}
            {hdr.show_logo && design.logo?.src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={design.logo.src} alt="" decoding="async" className="w-auto object-contain"
                style={{ height: `${Number(design.logoSize) || 36}px`, opacity: designNumber(design.logoOpacity,100,0,100) / 100, alignSelf: design.logoAlign === "left" ? "flex-start" : "center" }} />
            ) : null}
            {hdr.show_progress ? (() => {
              /* A barra conta só as lâminas que TÊM barra, não o funil inteiro.
                 Antes era (idx+1)/total sobre todas as lâminas: num funil de 14
                 a primeira pergunta já nascia em 28% e a última fechava em 64% —
                 a barra nunca enchia e o visitante não sabia quanto faltava.
                 O conjunto sai do próprio `show_progress` (global + override),
                 então quem liga/desliga a barra no construtor já define o
                 denominador. Sem campo novo, sem migration. */
              const comBarra = steps
                .map((s, i) => ({ step: s, index: i }))
                .filter(({ step: s, index: i }) => {
                  if (i === 0) return false;
                  const hasHeaderOverride = Object.values(s.headerOverride || {}).some(value => value !== undefined);
                  if (s.layers.some(l => l.type === "embed" || l.type === "video") && !hasHeaderOverride) return false;
                  const ownHeader = s.tela || s.layers.some(l => l.type === "options" && l.design?.preset === "resina");
                  return !((design as { presetTelas?: string }).presetTelas === "resina" && ownHeader);
                })
                .map(({ step: s, index: i }) => [i, ((s.headerOverride || {}) as Record<string, boolean | undefined>).show_progress] as const)
                .filter(([, v]) => (v !== undefined ? v : g.show_progress))
                .map(([i]) => i);
              const pos = comBarra.indexOf(idx);
              const quantas = comBarra.length;
              const pct = quantas && pos >= 0 ? ((pos + 1) / quantas) * 100 : ((idx + 1) / total) * 100;
              return (
                <div className="w-full">
                  {/* Pílula, não texto solto: é a forma da referência
                      (StepQuiz.tsx:60) — caixa alta, tracking largo, fundo e
                      borda claros derivados do tema. */}
                  {design.header?.progress !== "flat" && quantas > 1 && pos >= 0 ? (
                    <p className="mb-2 text-center">
                      <span style={estiloPilulaPergunta(design.themeColor || "#ea580c")}>
                        Pergunta {pos + 1} de {quantas}
                      </span>
                    </p>
                  ) : null}
                  <div role="progressbar" aria-label="Progresso do funil" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}
                    className="h-1.5 w-full overflow-hidden bg-black/10" style={{ borderRadius: design.header?.progress === "flat" ? 0 : 9999 }}>
                    <div className="h-full transition-[width] duration-500" style={{ width: `${pct}%`, background: design.themeColor || "#ea580c", borderRadius: "inherit" }} />
                  </div>
                </div>
              );
            })() : null}
          </header>
        );
      })()}

      {/* botão "Ir ao topo" (override por lâmina ou global) */}
      {(() => {
        const g = ((funnel.settings as { header?: Record<string, boolean> })?.header || {}) as Record<string, boolean | undefined>;
        const ov = (step.headerOverride || {}) as Record<string, boolean | undefined>;
        const goTop = (ov.go_to_top !== undefined ? ov.go_to_top : g.go_to_top) || false;
        if (!goTop || idx === 0) return null;
        return (
          <button onClick={() => (previewScroll?.current ?? window).scrollTo({ top: 0, behavior: prefersReducedMotion ? "instant" : "smooth" })} aria-label="Ir ao topo"
            className="fixed bottom-4 right-4 z-20 grid h-11 w-11 place-items-center rounded-full bg-black/70 text-lg text-white shadow-lg backdrop-blur">↑</button>
        );
      })()}

      {/* conteúdo */}
      <main className={`relative z-10 flex flex-1 flex-col ${sdbFeedback ? "sdb-main" : importedLayout ? "" : "px-5 py-6"}`} style={{ justifyContent: ALIGN[design.verticalAlign || "justify-start"] || "flex-start" }}>
        <AnimatePresence mode="wait">
          <motion.div
            key={idx}
            // `false` só na primeira pintura: é o que tira o opacity:0 do HTML
            // servido. Da 2ª lâmina em diante o fade/slide de entrada continua.
            // eslint-disable-next-line react-hooks/refs
            initial={primeiroPaint.current ? false : { opacity: 0, y: reducePreviewMotion ? 0 : 14 }}
            animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reducePreviewMotion ? 0 : -8 }}
            transition={{ duration: 0.28 }}
            className={`mx-auto flex w-full flex-col ${sdbFeedback ? "sdb-stage" : ""}`}
            data-question={sdbFeedback && camadas.some(layer => layer.type === "options") ? "" : undefined}
            style={sdbFeedback ? undefined : { maxWidth: importedLayout ? undefined : containerMax(design.container), gap: `${designNumber(design.gap,.6,0,3)}rem` }}
          >
            {(() => {
              /* Bloco OCULTO fica de fora aqui, na origem. O `Block` já pulava
                 ocultos no runtime, mas as telas de preset leem os blocos
                 direto e nunca olhavam o campo — então "ocultar" não fazia nada
                 nessas lâminas, e o botão parecia quebrado. Desocultar continua
                 possível pela lista do painel, que mostra ocultos riscados. */
              const ls = camadas.filter(layer => layer.id !== dockedButton?.id);
              /* MODO EDITOR desenha a MESMA tela do site.
                 Enquanto o editor renderizava a pilha de blocos crua e o site
                 renderizava a tela pronta, os dois nunca batiam — nenhum ajuste
                 de conteúdo resolvia, porque a diferença estava em QUEM desenha.
                 A primeira tentativa disto quebrou o construtor: sem bloco solto,
                 não havia onde clicar. Agora existe a lista de blocos no painel
                 de Etapa, que é por onde a seleção acontece nessas lâminas.
                 Lâmina SEM tela de preset continua na lista arrastável de
                 sempre — lá o clique no celular é o caminho natural. */
              const contemVideo = ls.some(l => l.type === "embed" || l.type === "video");
              const heroComVideo = contemVideo && (step as {tela?:string}).tela === "hero" && !ls.some(l => l.type === "text" && !/^\s*<style\b/i.test(String(l.content?.text || "")) && semHtml(l.content?.text));
              const temTelaPropria = (design as { presetTelas?: string }).presetTelas === "resina"
                && ((!!(step as { tela?: string }).tela && !heroComVideo)
                  || (idx === 0 && !contemVideo)
                  || ls.some((l) => l.type === "options" && l.design?.preset === "resina"));
              if (editor && !temTelaPropria) {
                return <EditableBlockList layers={ls} ctx={ctx} question={question} editor={editor} />;
              }
              /* LÂMINA DE PERGUNTA no formato da referência.
                 Aqui a TELA inteira troca, não só o bloco de opções: voltar em
                 chevron, pílula de posição, título responsivo com destaque,
                 subtítulo e o respiro de 320 ms ao marcar. Empilhar blocos não
                 chega nesse arranjo — foi o que eu tentei antes e não bateu.
                 Só entra quando o bloco pede `preset: "resina"`; sem isso, cai
                 no caminho de sempre e nenhum funil em produção muda. */
              /* HERO no formato da referência. Vale só na lâmina 0 e quando o
                 funil declara `presetTelas: "resina"` no design — é um campo do
                 FUNIL, não do bloco, porque o hero não tem um bloco que o
                 represente inteiro (ele é a lâmina toda). */
              const presetTelas = (design as { presetTelas?: string }).presetTelas === "resina";
              /* `idx === 0` cobria só a PRIMEIRA lâmina, e este funil tem dois
                 heros seguidos: o segundo caía em blocos soltos e ficava
                 visivelmente diferente do primeiro. Marcar `tela: "hero"`
                 permite que qualquer lâmina receba o desenho de hero.

                 O `!tela` é o que impede o atalho de sequestrar a lâmina: um
                 funil de UMA lâmina só tem a sua no índice 0, e sem esta guarda
                 uma VSL avulsa era desenhada como hero — os blocos apareciam
                 soltos e metade sumia. Quem declara `tela` já disse o que é;
                 a posição só decide quando ninguém disse nada. */
              const telaDeclarada = (step as { tela?: string }).tela;
              if (presetTelas && ((idx === 0 && !telaDeclarada && !contemVideo) || (telaDeclarada === "hero" && !heroComVideo))) {
                const textos = ls.filter((l) => l.type === "text" && semHtml(l.content?.text));
                const btn = ls.find((l) => l.type === "button");
                const imgs = [
                  ...ls.filter((l) => l.type === "image").map((l) => l.content?.image?.src),
                  // o carrossel guarda ou a URL crua ou {src}; os dois formatos
                  // existem no banco conforme a época em que o funil foi montado
                  ...((ls.find((l) => l.type === "carousel")?.content?.images || []) as unknown[]).map((im) =>
                    typeof im === "string" ? im : (im as { src?: string })?.src),
                ].filter(Boolean) as string[];
                const h = semHtmlMultilinha(textos[0]?.content?.text);
                return (
                  <ResinaHero
                    cor={design.themeColor || "#0284c7"}
                    titulo={h}
                    /* O medalhão vem do bloco CHECK da lâmina. Sem bloco, não
                       aparece — antes era fixo no componente, então existia no
                       site e não no construtor, e não dava para trocar o emoji
                       nem remover. */
                    emoji={(ls.find((l) => l.type === "check")?.content as { icone?: string })?.icone
                      ?? (ls.some((l) => l.type === "check") ? "🎁" : undefined)}
                    ctaImagem={(btn?.content as { imageSrc?: string })?.imageSrc || undefined}
                    // a cápsula recebe o trecho que o script marcou em <span>
                    capsula={(() => {
                      const m = /<span[^>]*color:[^>]*>([^<]+)<\/span>/i.exec(String(textos[0]?.content?.text || ""));
                      return m ? semHtml(m[1]) : undefined;
                    })()}
                    subtexto={textos[1] ? semHtml(textos[1].content?.text) : undefined}
                    cardTexto={textos[2] ? semHtml(textos[2].content?.text) : undefined}
                    imagens={imgs}
                    cta={semHtml(btn?.content?.label) || "COMEÇAR"}
                    onAvancar={() => ctx.navigate(btn?.content?.destination || "next")}
                  />
                );
              }
              /* RESULTADO — veredito com nota. Marcado por `tela` na LÂMINA
                 (não no bloco): a tela inteira é substituída, e nenhum bloco
                 sozinho a representa. */
              if (presetTelas && (step as { tela?: string }).tela === "resultado") {
                const textos = ls.filter((l) => l.type === "text" && semHtml(l.content?.text));
                const btn = ls.find((l) => l.type === "button");
                const img = ls.find((l) => l.type === "image")?.content?.image?.src;
                const tit = semHtml(textos[0]?.content?.text);
                const nota = Number((step as { nota?: number }).nota) || 94;
                return (
                  <ResinaResultado
                    cor={design.themeColor || "#0284c7"}
                    nota={nota}
                    minimo={Number((step as { minimo?: number }).minimo) || undefined}
                    imagem={img || undefined}
                    titulo={tit}
                    /* O chip verde recebe a NOTA, que é a afirmação da tela —
                       não a palavra mais longa, como no hero. Prefere a frase
                       inteira ("94% de compatibilidade") e cai no número solto
                       quando ela não estiver no texto. */
                    destaque={(() => {
                      const frase = `${nota}% de compatibilidade`;
                      if (tit.includes(frase)) return frase;
                      if (tit.includes(`${nota}%`)) return `${nota}%`;
                      return undefined;
                    })()}
                    reforco={textos[1]?.content?.text}
                    aprovacaoTitulo={textos[2] ? semHtml(textos[2].content?.text) : undefined}
                    aprovacaoTexto={textos[3] ? semHtml(textos[3].content?.text) : undefined}
                    cta={semHtml(btn?.content?.label) || "CONTINUAR"}
                    onAvancar={() => ctx.navigate(btn?.content?.destination || "next")}
                  />
                );
              }
              /* CAPTURA — a tela que converte.
                 Tudo que ela mostra vem de BLOCO: pílula, rótulos, prefixo,
                 texto de segurança. Antes vários desses eram fixos no código —
                 apareciam no site, não apareciam no construtor, e o que você
                 escrevia no bloco era ignorado. */
              if (presetTelas && (step as { tela?: string }).tela === "captura") {
                const alertas = ls.filter((l) => l.type === "alert" && semHtml(l.content?.text));
                const btn = ls.find((l) => l.type === "button");
                const img = ls.find((l) => l.type === "image")?.content?.image?.src;
                /* A POSIÇÃO em relação ao botão decide o papel do texto: antes
                   dele é conteúdo (título, subtexto, título do formulário),
                   depois dele é rodapé. Antes eu usava "o último texto é o
                   rodapé", e bastava editar ou mover um bloco para outro texto
                   virar o último e assumir o lugar errado — regra que o Luca não
                   tinha como prever olhando a tela. */
                const iBtn = btn ? ls.indexOf(btn) : ls.length;
                const ehTexto = (l: (typeof ls)[number]) => l.type === "text" && semHtml(l.content?.text);
                const textos = ls.filter((l, i) => ehTexto(l) && i < iBtn);
                const rodapes = ls.filter((l, i) => ehTexto(l) && i > iBtn);
                const tit = semHtmlMultilinha(textos[0]?.content?.text);
                const marcado = /<span[^>]*color:[^>]*>([^<]+)<\/span>/i.exec(String(textos[0]?.content?.text || ""))?.[1];
                /* Os campos do formulário: telefone é o que tem tipo ou máscara
                   de telefone; o outro campo é o nome. Mesma heurística do
                   `submitFields`, para os dois concordarem sobre qual é qual. */
                const campos = ls.filter((l) => l.type === "field");
                const ehFone = (l: (typeof campos)[number]) =>
                  l.content?.type === "phone" || l.content?.mask === "phone_br"
                  || /tel|whats|phone|celular|wpp|fone/i.test(String(l.content?.name || l.content?.label || ""));
                const cFone = campos.find(ehFone);
                const cNome = campos.find((l) => l !== cFone);
                return (
                  <ResinaCaptura
                    cor={design.themeColor || "#0284c7"}
                    /* a pílula do topo é o 1º ALERTA da lâmina; sem bloco de
                       alerta, ela simplesmente não aparece */
                    selo={alertas[0] ? semHtml(alertas[0].content?.text) : undefined}
                    titulo={tit}
                    destaque={marcado ? semHtml(marcado) : undefined}
                    /* HTML cru, não `semHtml`: negrito, cor e pílula da copy
                       organizam a leitura, e tirar as tags devolvia parágrafo
                       cinza corrido — era por isso que reformatar a copy no
                       construtor "não mudava nada" na tela. */
                    subtexto={textos[1]?.content?.text}
                    imagem={img || undefined}
                    aviso={alertas[1]?.content?.text}
                    formTitulo={textos[2] ? semHtml(textos[2].content?.text) : undefined}
                    // rótulos e dicas saem dos PRÓPRIOS campos
                    rotuloNome={semHtml(cNome?.content?.label) || undefined}
                    rotuloTelefone={semHtml(cFone?.content?.label) || undefined}
                    dicaNome={semHtml(cNome?.content?.placeholder) || undefined}
                    dicaTelefone={semHtml(cFone?.content?.placeholder) || undefined}
                    prefixo={(cFone?.design as { prefixo?: string })?.prefixo ?? "🇧🇷 +55"}
                    emCard={(cNome?.design as { card?: boolean })?.card ?? true}
                    // rodapé = texto que está DEPOIS do botão
                    seguranca={rodapes[0]?.content?.text}
                    travarAteValido={(btn?.design as { travar?: boolean })?.travar ?? true}
                    cta={semHtml(btn?.content?.label) || "QUERO RECEBER"}
                    enviando={submitting}
                    onEnviar={(d) => submitFields(d)}
                  />
                );
              }
              /* PÓS-CAPTURA — confirmação. O nome vem do estado preenchido na
                 lâmina anterior; ausente (acesso direto a esta URL), a frase
                 simplesmente começa sem o vocativo. */
              if (presetTelas && (step as { tela?: string }).tela === "pos-captura") {
                const textos = ls.filter((l) => l.type === "text" && semHtml(l.content?.text));
                const alertas = ls.filter((l) => l.type === "alert" && semHtml(l.content?.text));
                const btn = ls.find((l) => l.type === "button");
                return (
                  <ResinaPosCaptura
                    cor={design.themeColor || "#0284c7"}
                    /* selo de confirmação vem do bloco CHECK; sem ele a tela
                       começa direto no título */
                    check={ls.some((l) => l.type === "check")}
                    nome={name || undefined}
                    titulo={semHtml(textos[0]?.content?.text) || "Pronto!"}
                    texto={textos[1]?.content?.text}
                    alerta={alertas[0] ? semHtml(alertas[0].content?.text) : undefined}
                    recadoTitulo={textos[2] ? semHtml(textos[2].content?.text) : undefined}
                    recadoTexto={textos[3]?.content?.text}
                    recadoDestaque={textos[4] ? semHtml(textos[4].content?.text) : undefined}
                    recadoFim={textos[5] ? semHtml(textos[5].content?.text) : undefined}
                    chamada={textos[6] ? semHtml(textos[6].content?.text) : undefined}
                    cta={semHtml(btn?.content?.label) || "CONTINUAR"}
                    onAvancar={() => ctx.navigate(btn?.content?.destination || "next")}
                  />
                );
              }
              /* DIAGNÓSTICO — a espera. Reaproveita o `content` do bloco
                 `loading` que a lâmina já tem (segundos e mensagens), então
                 marcar `tela` troca só o desenho, sem remontar o dado. */
              if (presetTelas && (step as { tela?: string }).tela === "diagnostico") {
                const load = ls.find((l) => l.type === "loading");
                const c = (load?.content || {}) as { seconds?: number; messages?: unknown[]; title?: string };
                const msgs = (Array.isArray(c.messages) ? c.messages : []).map((m) => {
                  const o = m as { text?: string; label?: string; icon?: string; emoji?: string };
                  return { texto: semHtml(o?.text || o?.label) || "Processando…", icone: o?.icon || o?.emoji };
                });
                const btn = ls.find((l) => l.type === "button");
                return (
                  <ResinaDiagnostico
                    cor={design.themeColor || "#0284c7"}
                    mensagens={msgs.length ? msgs : [{ texto: semHtml(c.title) || "Analisando o seu perfil…", icone: "🔎" }]}
                    duracaoMs={(Number(c.seconds) || 5) * 1000}
                    /* Peças escolhidas no construtor. Os padrões (anel novo +
                       caixas, sem pílulas) são o que o Luca definiu — sem
                       campo gravado, é isso que sai. */
                    anel={(c as { anel?: "novo" | "antigo" }).anel ?? "novo"}
                    pilulas={(c as { pilulas?: boolean }).pilulas ?? false}
                    caixas={(c as { caixas?: boolean }).caixas ?? true}
                    onFim={() => ctx.navigate(btn?.content?.destination || "next")}
                  />
                );
              }
              /* VSL — a única tela escura. O `revealAt` do botão já existia
                 para esconder o CTA até o pitch passar; aqui ele governa a
                 tela inteira, incluindo a barra de vagas. */
              if (presetTelas && (step as { tela?: string }).tela === "vsl") {
                const emb = ls.find((l) => l.type === "embed" || l.type === "video");
                /* TODOS os botões, não só o primeiro. O 2º CTA (abaixo da
                   garantia) era inventado pela tela, então duplicar o botão no
                   construtor criava um bloco que ela ignorava: o bloco existia
                   no painel e editá-lo não mudava nada na tela. Agora duplicar
                   É o gesto que cria o 2º CTA — e ocultá-lo o remove. */
                const btns = ls.filter((l) => l.type === "button");
                const btn = btns[0];
                const btn2 = btns[1];
                /* A LARGURA vem junto: a tela desenhava as imagens com maxWidth
                   cravado e ignorava o campo "Largura (%)" do bloco — mexer no
                   construtor não mudava nada na tela. */
                const imgs = ls.filter((l) => l.type === "image")
                  .map((l) => ({ src: l.content?.image?.src, largura: Number(l.design?.basis) || undefined }));

                /* A POSIÇÃO em relação ao botão decide o papel do bloco, como
                   na captura: antes dele é conteúdo do topo (chamada, avisos),
                   depois é a seção de garantia. Sem isso, o único texto da
                   lâmina — o título da garantia — virava a chamada do player.

                   Declarado ANTES de quem usa: `antesDoBtn` estava embaixo dos
                   filtros que o chamam, e `const` não é içado — o navegador
                   lançava "Cannot access before initialization" e derrubava a
                   lâmina. O build não pega isso porque a chamada acontece dentro
                   de um callback, e só o runtime sabe quando ele roda. */
                const iBtn0 = ls.findIndex((l) => l.type === "button");
                const antesDoBtn = (i: number) => iBtn0 < 0 || i < iBtn0;

                const textoVisivel = (l: Layer) => l.type === "text" && semHtml(l.content?.text) &&
                  (!preview || l.content.revealClock !== "video" ||
                    (configuredPreview ? resultClock.segundos : simulateVideoTime ? videoSeconds : Infinity) >= (Number(l.content.revealAt) || 0));
                const textosTopo = ls.filter((l, i) => textoVisivel(l) && antesDoBtn(i));
                const textosGarantia = ls.filter((l, i) => textoVisivel(l) && !antesDoBtn(i));

                /* O DISCLAIMER é bloco próprio e se desenha sozinho (faixa que
                   sangra até as bordas), então esta tela não precisa saber dele
                   — basta renderizá-lo antes de tudo. Os ALERTAS antes do botão
                   viram avisos acima do player; o de depois é a pílula da
                   garantia. Nenhum bloco é descartado. */
                const disclaimers = ls.filter((l) => l.type === "disclaimer");
                const alertas = ls.filter((l, i) => l.type === "alert" && semHtml(l.content?.text) && antesDoBtn(i))
                  .map((l) => String(l.content?.text));
                const chipGarantia = ls.find((l, i) => l.type === "alert" && semHtml(l.content?.text) && !antesDoBtn(i));
                // o destino do botão vence; o checkout do funil é a rede de
                // segurança para quando a lâmina foi montada sem link
                const destino = btn?.content?.destination || funnel.checkoutUrl || "";
                return (
                  <ResinaVSL
                    cor={design.themeColor || "#0284c7"}
                    fundo={(step as { fundo?: string }).fundo}
                    /* A cor do CTA sai do PRÓPRIO botão, onde já existe o campo
                       "Cor do botão". Antes vinha de `step.ctaCor`, e a mesma
                       decisão morava em dois painéis diferentes. */
                    ctaCor={(btn?.design?.backgroundColor as string) || undefined}
                    embedHtml={String(emb?.content?.embedHtml || "")}
                    // no construtor o player vira marcador: cada montagem do
                    // VTurb deixava um player vivo, e alternar entre etapas
                    // acumulava até a aba travar
                    preview={preview}
                    cta={semHtml(btn?.content?.label) || "QUERO GARANTIR MINHA VAGA"}
                    checkoutUrl={destino}
                    revelarEm={Number(btn?.content?.revealAt) || 0}
                    tempoSimulado={preview && simulateVideoTime ? videoSeconds : undefined}
                    configuredPreview={configuredPreview}
                    alertas={alertas}
                    topo={disclaimers.map((l) => (
                      <Block key={l.id} layer={l} ctx={ctx} question={question} indice={0} />
                    ))}
                    /* O ranking se desenha sozinho (o card das três linhas),
                       então a tela só precisa dar-lhe lugar — logo abaixo do
                       CTA, onde a pressão de perder posição encontra o botão.
                       Mesmo tratamento do disclaimer. */
                    aposCta={ls.filter((l) => l.type === "ranking").map((l) => (
                      <Block key={l.id} layer={l} ctx={ctx} question={question} indice={0} />
                    ))}
                    /* Campo VAZIO é escolha, não ausência: quer dizer "sem aviso
                       de espera". O `|| undefined` transformava vazio em
                       ausente e a tela caía no texto padrão — não havia como
                       tirar o aviso pelo painel. */
                    textoEspera={btn?.content?.waitText === "" ? "" : (semHtml(btn?.content?.waitText) || undefined)}
                    // antes do botão = chamada do player; depois = garantia
                    headline={textosTopo[0] ? semHtml(textosTopo[0].content?.text) : undefined}
                    garantiaTitulo={textosGarantia[0] ? semHtmlMultilinha(textosGarantia[0].content?.text) : undefined}
                    /* O tamanho da fonte vem do bloco. A tela cravava 24px e o
                       campo do construtor não surtia efeito. */
                    tamanhoHeadline={Number(textosTopo[0]?.design?.fontSize) || undefined}
                    tamanhoGarantia={Number(textosGarantia[0]?.design?.fontSize) || undefined}
                    /* card = termos da garantia; 2º alerta = pílula abaixo do
                       CTA repetido. Blocos comuns, montados pela tela. */
                    garantiaTexto={ls.find((l) => l.type === "card")?.content?.text}
                    garantiaChip={chipGarantia ? String(chipGarantia.content?.text) : undefined}
                    /* 2º botão da lâmina = CTA repetido abaixo da garantia.
                       Sem 2º botão, a tela não desenha nenhum — quem decide é
                       o construtor, não o componente. */
                    ctaRepete={btn2 ? {
                      label: semHtml(btn2.content?.label) || "QUERO GARANTIR MINHA VAGA",
                      cor: (btn2.design?.backgroundColor as string) || undefined,
                      url: btn2.content?.destination || destino,
                    } : null}
                    garantiaImagem={imgs[0]?.src || undefined}
                    larguraGarantia={imgs[0]?.largura}
                    pagamentosImagem={imgs[1]?.src || undefined}
                    larguraPagamentos={imgs[1]?.largura}
                    /* Provas de confiança: só existem se a lâmina tiver o bloco
                       `trust`. Removê-lo em "Blocos desta lâmina" apaga o
                       medalhão, as bandeiras e os selos de uma vez. */
                    selos={(() => {
                      const t = ls.find((l) => l.type === "trust")?.content as {
                        seloGarantia?: boolean; dias?: number; bandeiras?: boolean;
                        selosConfianca?: boolean; formas?: string; seguranca?: string;
                      } | undefined;
                      if (!t) return undefined;
                      return {
                        seloGarantia: t.seloGarantia !== false,
                        dias: Number(t.dias) || 7,
                        bandeiras: t.bandeiras !== false,
                        selosConfianca: t.selosConfianca !== false,
                        formas: String(t.formas ?? "").split(",").map((s) => s.trim()).filter(Boolean),
                        seguranca: String(t.seguranca ?? ""),
                      };
                    })()}
                    /* A logo vem do DESIGN do funil, o mesmo campo que o header
                       usa nas outras lâminas — configurada num lugar só.
                       Obedece ao `show_logo` DA LÂMINA: é a chave que já existe
                       no construtor para as outras telas, então ligar e desligar
                       a logo da VSL não precisa de campo novo. */
                    logo={((step as { headerOverride?: { show_logo?: boolean } }).headerOverride?.show_logo === false)
                      ? undefined
                      : (design as { logo?: { src?: string } }).logo?.src}
                    logoAltura={Number((design as { logoSize?: string }).logoSize) * 0.74 || undefined}
                    selosImagem={(step as { selosImagem?: string }).selosImagem}
                    rodape={(step as { rodape?: string }).rodape}
                    termosUrl={funnel.settings?.termosUrl}
                    privacidadeUrl={funnel.settings?.privacidadeUrl}
                    onCheckout={() => { if (!preview) fireMetaEvent("InitiateCheckout"); }}
                  />
                );
              }
              const opt = ls.find((l) => l.type === "options");
              if (opt?.design?.preset === "resina" && !opt.content?.multiple && !opt.content?.awaitSubmit && !opt.display && !opt.design?.states && !opt.design?.fontFamily && opt.design?.fontSize == null && !opt.design?.textColor) {
                const idsComBarra = steps
                  .map((s, i) => [i, ((s.headerOverride || {}) as Record<string, boolean | undefined>).show_progress] as const)
                  .filter(([, v]) => (v !== undefined ? v : ((funnel.settings as { header?: Record<string, boolean> })?.header || {}).show_progress))
                  .map(([i]) => i);
                /* A pergunta está no bloco de TEXTO da lâmina, não em
                   `step.title` — esse é o nome administrativo ("Card 07 —
                   Pergunta 5") e foi o que apareceu na tela quando troquei a
                   lâmina inteira sem levar o texto junto. O 2º bloco de texto,
                   se houver, é o subtítulo. */
                const textos = ls.filter((l) => l.type === "text" && semHtml(l.content?.text));
                const brutoTitulo = textos[0]?.content?.text || opt.content?.introduction || question;
                const titulo = semHtml(brutoTitulo);
                /* O destaque já vem marcado num <span style="color:…"> gravado
                   pelo script. Aproveito o que está lá em vez de re-adivinhar:
                   duas heurísticas iguais escritas em lugares diferentes é como
                   as divergências começam. */
                const marcado = /<span[^>]*color:[^>]*>([^<]+)<\/span>/i.exec(String(brutoTitulo))?.[1];
                return (
                  <ResinaQuiz
                    cor={design.themeColor || "#0284c7"}
                    pergunta={titulo}
                    destaque={marcado ? semHtml(marcado) : undefined}
                    subtitulo={textos[1] ? semHtml(textos[1].content?.text) : undefined}
                    opcoes={(opt.content?.options || []).map((o) => ({
                      id: o.id,
                      label: semHtml(o.label),
                      // `?? undefined`: no banco esses campos vêm `null`, e a
                      // prop é opcional — `null` não satisfaz `string | undefined`.
                      emoji: (o.image?.type === "emoji" ? o.image?.src : o.emoji) ?? undefined,
                      imagem: (o.image?.type === "image" ? o.image?.src : undefined) ?? undefined,
                    }))}
                    posicao={idsComBarra.indexOf(idx) + 1 || undefined}
                    total={idsComBarra.length || undefined}
                    onVoltar={canBack ? back : undefined}
                    onEscolha={(o) => {
                      const orig = (opt.content?.options || []).find((x) => x.id === o.id);
                      if (orig) ctx.setAnswer?.(opt.id, { optionIds: [orig.id], labels: [o.label], values: [orig.value || o.label], points: orig.points || 0, destination: orig.destination });
                      ctx.trackAnswer(step.id, titulo, orig?.value || o.label);
                      ctx.navigate(orig?.destination || "next");
                    }}
                  />
                );
              }
              // agrupa IMAGENS consecutivas numa linha (igual inlead: 3 fotos 33% lado a lado)
              const out: React.ReactNode[] = [];
              for (let k = 0; k < ls.length; k++) {
                const l = ls[k];
                if (!sdbFeedback && l.type === "image" && ls[k + 1]?.type === "image") {
                  const grp = [l];
                  while (ls[k + 1]?.type === "image") grp.push(ls[++k]);
                  out.push(
                    <div key={l.id} className="flex w-full items-start justify-center gap-2">
                      {grp.map((g) => (
                        <div key={g.id} className="min-w-0 flex-1">
                          <Block layer={g} ctx={ctx} question={question} />
                        </div>
                      ))}
                    </div>,
                  );
                } else {
                  // `out.length` e não `k`: o índice conta o que já foi
                  // EMPILHADO na tela — senão um grupo de imagens (que vira um
                  // item só) deixa buracos na cascata de entrada.
                  out.push(<Block key={l.id} layer={l} ctx={ctx} question={question} indice={out.length} />);
                }
              }
              return out;
            })()}
          </motion.div>
        </AnimatePresence>
        {preview && <div role="status" className="mx-auto max-w-lg">
          {previewNavigationNotice && <p role="status" className="my-3 rounded-lg bg-slate-100 p-3 text-sm text-slate-900">{previewNavigationNotice}</p>}
        </div>}
        {selectionError && <p role="alert" className="mx-auto my-3 max-w-lg rounded-lg bg-red-50 p-3 text-sm text-red-800">{selectionError}</p>}
      </main>

      {dockedButton ? <div className="sdb-dock"><div className="sdb-dock-inner">
        {editor ? <EditableBlockList layers={[dockedButton]} ctx={ctx} question={question} editor={editor} />
          : <Block layer={dockedButton} ctx={ctx} question={question} />}
      </div></div> : null}

      {funnel.settings?.footer ? (
        <footer className="relative z-10 px-5 pb-6 pt-2 text-center text-xs opacity-50">{funnel.settings.footer}</footer>
      ) : null}

      {/* setinha pulsante "role pra baixo" — liga/desliga em Design → Header.
          Chave ausente = ligada (é o estado de todos os funis publicados). */}
      <ScrollHint dep={idx} enabled={!sdbFeedback && scrollHintLigado} />
    </div>
    </LayersEditContext.Provider>
  );
}
