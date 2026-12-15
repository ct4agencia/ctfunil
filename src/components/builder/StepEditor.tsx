"use client";

import { useContext, useState } from "react";
import dynamic from "next/dynamic";
import { WorkspaceSelect } from "@/components/ui/WorkspaceSelect";
// Mesmo dnd-kit do painel de blocos — nenhuma dependência nova para reordenar
// as duas peças do popup.
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type {
  Step, RouletteStep, ScratchStep, ScratchCard, MeasureStep, SliderStep, HeroStep, NameStep, ConfirmStep, QuestionStep, LoadingStep, GaugeStep,
  ResultStep, OfferStep, CaptureStep, PostStep, BridgeStep, VslStep, RouletteSegment, LoadingCheckpoint, ScarcityBar, StepAppearance, TipografiaPopup,
} from "@/lib/quiz/types";
import type { StepCtx } from "@/components/quiz/steps";
import { FUNNEL_FONTS } from "@/lib/quiz/layers/design";
import { checarLink, ehLinkWhatsapp, linkSeguro, mensagemLinkInvalido } from "@/lib/quiz/link-seguro";
import { CONTRASTE_GRANDE, CONTRASTE_TEXTO, formatarRazao, razaoContraste } from "@/lib/quiz/contraste";
import { ROULETTE_STYLES, ROULETTE_ENGINES } from "@/lib/quiz/types";
// Presets de movimento da roleta interativa — os mesmos que /lab/roleta usa,
// para o que o Luca ouve no laboratório ser o que o funil publica.
import { PRESETS as PRESETS_ROLETA, PADRAO as PARAMS_PADRAO_ROLETA } from "@/lib/quiz/roleta-fisica";
import { Field, Text, Area, HtmlField, ImageField, Num, Toggle, Select, StringList, OptionsList, TemaFunilContext, AudioField } from "./fields";
import { playSpinTicks, playWin } from "@/lib/quiz/sound";
import { clampRedirectSeconds, ROULETTE_REDIRECT_SECONDS_DEFAULT, ROULETTE_REDIRECT_SECONDS_MAX, ROULETTE_REDIRECT_SECONDS_MIN } from "@/lib/quiz/roleta-redirect";
// Seletor único do painel. Substitui os <input type="color"> nativos, que aqui
// apareciam em 4 tamanhos diferentes de swatch e sem campo hex.
import ColorField from "@/components/ui/ColorField";
// Popup da vitória como componente próprio (painel/PopupVitoria.tsx): sem o provedor, nada muda aqui.
import { PopupDaVitoriaContext } from "./painel/contexto";

/**
 * Grade de 2 colunas. DEFINIDA NO MÓDULO (fora do componente) de propósito:
 * se ficasse dentro do render, viraria um tipo novo a cada tecla e o React
 * remontaria os inputs → o campo perderia o foco a cada caractere digitado.
 */
function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
}

/** Editor de fundo full-screen: 2 cores → gradiente + campo CSS livre + presets. */
function BgField({ value, onChange, onImagem }: { value?: string; onChange: (v: string | undefined) => void; onImagem?: (css: string) => void }) {
  const [c1, setC1] = useState("#1a1340");
  const [c2, setC2] = useState("#0a0a1a");
  const PRESETS = [
    { name: "Roxo escuro", css: "radial-gradient(120% 80% at 50% 35%, #2a1d4d 0%, #150f29 55%, #0a0a1a 100%)" },
    { name: "Âmbar quente", css: "linear-gradient(180deg, #fbe7c6 0%, #f3c969 100%)" },
    { name: "Preto premium", css: "radial-gradient(120% 80% at 50% 30%, #1c1c22 0%, #0a0a0a 100%)" },
    { name: "Azul noite", css: "linear-gradient(180deg, #1e3a5f 0%, #0a1a2e 100%)" },
  ];
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <ColorField value={c1} onChange={setC1} className="h-9 w-10" label="Cor do topo" />
        <ColorField value={c2} onChange={setC2} className="h-9 w-10" label="Cor da base" />
        <button type="button" onClick={() => onChange(`linear-gradient(180deg, ${c1} 0%, ${c2} 100%)`)} className="rounded-md bg-neutral-900 px-2.5 py-1.5 text-xs font-semibold text-white">Aplicar gradiente</button>
        {value ? <button type="button" onClick={() => onChange(undefined)} className="text-xs font-semibold text-neutral-500 hover:text-neutral-900">Restaurar padrão</button> : null}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button key={p.name} type="button" onClick={() => onChange(p.css)} className="rounded-md border border-neutral-200 px-2 py-1 text-[11px] hover:border-neutral-400" style={{ background: p.css, color: "#fff", textShadow: "0 1px 2px #000" }}>{p.name}</button>
        ))}
      </div>
      {/* IMAGEM de fundo: sobe pro storage e vira url(...) no mesmo campo CSS */}
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50">
        Anexar imagem de fundo
        <input
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              const fd = new FormData();
              fd.append("file", f);
              const r = await fetch("/api/upload", { method: "POST", body: fd });
              const j = await r.json();
              if (j.url) {
                const css = `url("${j.url}")`;
                // UM patch só: a url e o enquadramento saem juntos. Separá-los
                // gerava um render intermediário com a arte sem enquadramento
                // (texto escuro sobre a imagem, logo cortada, conteúdo por cima).
                if (onImagem) onImagem(css);
                else onChange(css);
              } else alert(j.error || "Falha no upload");
            } catch { alert("Falha no upload"); }
            e.target.value = "";
          }}
        />
      </label>
      <input className="w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-xs" value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)} placeholder="linear-gradient(180deg, #f3c969, #e89b3a) ou uma cor" />
      {value ? <div className="h-10 w-full rounded-lg border border-neutral-200" style={{ background: value }} /> : null}
    </div>
  );
}

/* ── ordem das peças do popup de prêmio ──────────────────────────────────
   Duas peças só, mas arrastáveis: a alternativa seria um "imagem embaixo?" que
   descreve a mesma coisa por negação e não mostra o resultado. Aqui a lista É a
   ordem que a tela percorre — o que se vê arrastando é o que o visitante vê. */

export type PecaPopup = "imagem" | "texto";
const NOME_PECA: Record<PecaPopup, string> = { imagem: "🖼 Imagem", texto: "📝 Título e texto" };

function PecaArrastavel({ id }: { id: PecaPopup }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }}
      className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs text-neutral-700"
    >
      <button
        type="button" {...attributes} {...listeners}
        className="cursor-grab text-neutral-300 active:cursor-grabbing hover:text-neutral-500"
        title="Arraste para reordenar" aria-label={`Arraste ${NOME_PECA[id]}`}
      >⠿</button>
      {NOME_PECA[id]}
    </div>
  );
}

export function OrdemPopup({ ordem, onChange }: { ordem: PecaPopup[]; onChange: (v: PecaPopup[]) => void }) {
  // 6px antes de arrastar: sem isso o clique no punho já contaria como arraste
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const fim = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const de = ordem.indexOf(active.id as PecaPopup);
    const para = ordem.indexOf(over.id as PecaPopup);
    if (de < 0 || para < 0) return;
    onChange(arrayMove(ordem, de, para));
  };
  return (
    /* `id` explícito: a página tem outros DndContext (etapas e blocos) e sem ele
       o dnd-kit avisa de colisão de id no console. */
    <DndContext id="popup-ordem" sensors={sensors} collisionDetection={closestCenter} onDragEnd={fim}>
      <SortableContext items={ordem} strategy={verticalListSortingStrategy}>
        <div className="space-y-1.5">
          {ordem.map((peca) => <PecaArrastavel key={peca} id={peca} />)}
        </div>
      </SortableContext>
    </DndContext>
  );
}

/* ── Roleta: botão do resultado, redirecionamento e estilo do popup ─────────
   Definidos no módulo (fora do StepEditor) pelo mesmo motivo do Grid: dentro
   do render, cada tecla remontaria os campos e o foco se perderia. */
const PESOS_POPUP = [{ value: "", label: "Padrão" }, ...[400, 500, 600, 700, 800, 900].map(peso => ({ value: String(peso), label: String(peso) }))];
const FONTES_POPUP = [{ value: "", label: "Padrão do funil" }, ...FUNNEL_FONTS.map(fonte => ({ value: fonte, label: fonte }))];
export const ENTRADAS_POPUP: { value: NonNullable<RouletteStep["popupEntrada"]>; label: string }[] = [
  { value: "mola", label: "Mola (padrão)" }, { value: "fade", label: "Aparecer" }, { value: "zoom", label: "Zoom" },
  { value: "subir", label: "Subir" }, { value: "nenhuma", label: "Sem animação" },
];
export const CartaoPremio = dynamic(() => import("@/components/quiz/steps").then(m => m.CartaoPremio), { ssr: false });
const campoNumero = "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm";

/** Texto, link e mensagem do WhatsApp do botão do resultado (popup ou lâmina). */
export function BotaoResultadoFields({ s, p }: { s: RouletteStep; p: (patch: Partial<RouletteStep>) => void }) {
  const link = checarLink(s.winCtaUrl);
  const whatsapp = link?.ok && ehLinkWhatsapp(link.url) && !link.url.searchParams.has("text");
  return (
    <>
      <Field label="Texto do botão do resultado"><Text value={s.winCta} onChange={(v) => p({ winCta: v })} /></Field>
      <Field label="Link do botão" full>
        <Text value={s.winCtaUrl} onChange={(v) => p({ winCtaUrl: v.trim() || undefined })} placeholder="https://…" />
        <span className={`mt-1 block text-[11px] leading-snug ${link && !link.ok ? "font-semibold text-red-600" : "text-neutral-500"}`} role={link && !link.ok ? "alert" : undefined}>
          {link && !link.ok ? mensagemLinkInvalido(link.motivo) : "Vazio: o botão leva para a próxima etapa. O link recebe as UTMs da página."}
        </span>
      </Field>
      {whatsapp || s.winCtaMensagem ? (
        <Field label="Mensagem pronta do WhatsApp" full>
          <Area value={s.winCtaMensagem} onChange={(v) => p({ winCtaMensagem: v || undefined })} rows={2} />
          <span className="mt-1 block text-[11px] leading-snug text-neutral-500">Vai escrita na conversa quando o link é do WhatsApp (wa.me) e ainda não tem mensagem.</span>
        </Field>
      ) : null}
    </>
  );
}

/** O que a pessoa vê depois da vitória, para cada combinação de popup e redirecionamento. */
function explicarCombinacao(popup: boolean, redirecionar: boolean, temLink: boolean) {
  const acao = temLink ? "abre o link do botão" : "vai para a próxima etapa";
  if (popup && redirecionar) return `O popup mostra a contagem e, no zero, ${acao}.`;
  if (popup) return "O popup fica aberto até a pessoa tocar no botão.";
  if (redirecionar) return `O resultado aparece na própria tela, com a contagem embaixo; no zero, ${acao}.`;
  return "O resultado aparece na própria tela e espera o toque no botão.";
}

export function RedirecionamentoFields({ s, p, ultimaEtapa }: { s: RouletteStep; p: (patch: Partial<RouletteStep>) => void; ultimaEtapa?: boolean }) {
  const ligado = s.popupAutoRedirect === true;
  const temLink = Boolean(linkSeguro(s.winCtaUrl));
  return (
    <div className="mt-3 rounded-lg border border-neutral-200 bg-white p-3">
      <Toggle label="Redirecionar automaticamente" value={ligado} onChange={(v) => p({ popupAutoRedirect: v })} />
      {ligado ? (
        <div className="mt-3">
          <Field label="Segundos até redirecionar">
            <input type="number" inputMode="numeric" step={1} min={ROULETTE_REDIRECT_SECONDS_MIN} max={ROULETTE_REDIRECT_SECONDS_MAX}
              placeholder={String(ROULETTE_REDIRECT_SECONDS_DEFAULT)} value={s.popupAutoRedirectSeconds ?? ""}
              onChange={(e) => p({ popupAutoRedirectSeconds: e.target.value === "" ? undefined : clampRedirectSeconds(Number(e.target.value)) })}
              className="w-28 rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
          </Field>
          <p className="mt-1 text-[11px] text-neutral-500">De {ROULETTE_REDIRECT_SECONDS_MIN} a {ROULETTE_REDIRECT_SECONDS_MAX} (vazio = {ROULETTE_REDIRECT_SECONDS_DEFAULT}). A contagem começa quando o resultado aparece.</p>
        </div>
      ) : null}
      <p className="mt-2 text-[11px] leading-snug text-neutral-600">{explicarCombinacao(!!s.popupEnabled, ligado, temLink)}</p>
      {ultimaEtapa && !temLink ? (
        <p role="alert" className="mt-2 rounded-md bg-amber-50 px-2 py-1.5 text-[11px] font-semibold leading-snug text-amber-900 ring-1 ring-amber-200">
          Esta roleta é a última etapa e o botão não tem link: o botão{ligado ? " e o redirecionamento" : ""} não levam a lugar nenhum. Coloque um link no botão ou adicione uma etapa depois.
        </p>
      ) : null}
    </div>
  );
}

/** Fonte, tamanho, peso e cor de um texto do popup. Vazio mantém o padrão. */
/** Tipografia sem chaves vazias; sem nenhuma, volta `undefined` (= padrão). */
export function limparTipografia(t: TipografiaPopup): TipografiaPopup | undefined {
  const proximo: TipografiaPopup = { ...t };
  for (const chave of Object.keys(proximo) as (keyof TipografiaPopup)[]) if (proximo[chave] === undefined || proximo[chave] === "") delete proximo[chave];
  return Object.keys(proximo).length ? proximo : undefined;
}

export function TipografiaFields({ titulo, valor, padraoTamanho, padraoCor, comCor = true, onChange }: {
  titulo: string; valor?: TipografiaPopup; padraoTamanho: number;
  /** cor que vale quando o campo está vazio, mostrada ao lado do seletor */
  padraoCor?: string;
  /** a cor do texto do botão mora junto das cores do popup, não aqui */
  comCor?: boolean;
  onChange: (v: TipografiaPopup | undefined) => void;
}) {
  const t = valor ?? {};
  const set = (patch: Partial<TipografiaPopup>) => onChange(limparTipografia({ ...t, ...patch }));
  return (
    <fieldset className="rounded-lg border border-neutral-200 bg-white p-2.5">
      <legend className="px-1 text-xs font-semibold text-neutral-600">{titulo}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Fonte"><WorkspaceSelect label={`Fonte — ${titulo}`} value={t.fonte ?? ""} onChange={(v) => set({ fonte: v || undefined })} options={FONTES_POPUP} /></Field>
        <Field label="Tamanho (px)">
          <input type="number" min={10} max={64} placeholder={String(padraoTamanho)} value={t.tamanho ?? ""} aria-label={`Tamanho — ${titulo}`}
            onChange={(e) => set({ tamanho: e.target.value ? Number(e.target.value) : undefined })} className={campoNumero} />
        </Field>
        <Field label="Peso"><WorkspaceSelect label={`Peso — ${titulo}`} value={t.peso ? String(t.peso) : ""} onChange={(v) => set({ peso: v ? Number(v) : undefined })} options={PESOS_POPUP} /></Field>
        {comCor ? (
          <Field label="Cor">
            {/* Largura fixa: dentro desta linha o seletor com `w-full` encolhia
                até virar um traço e não dava para clicar (relato do Luca, 26/11). */}
            <div className="flex items-center gap-2">
              <ColorField value={t.cor ?? ""} onChange={(v) => set({ cor: v || undefined })} allowEmpty className="h-9 w-12 shrink-0" label={`Cor — ${titulo}`} />
              {t.cor
                ? <button type="button" onClick={() => set({ cor: undefined })} className="text-[11px] text-neutral-500 underline">voltar ao padrão</button>
                : <span className="text-[11px] text-neutral-400">padrão{padraoCor ? ` (${padraoCor})` : ""}</span>}
            </div>
          </Field>
        ) : null}
      </div>
    </fieldset>
  );
}

/** Avisos de contraste (WCAG 2.x) do popup: orientam, não impedem salvar. */
export function avisosContraste(s: RouletteStep, fundoTema?: string | null) {
  const fundo = s.popupBg || fundoTema || undefined;
  const texto = s.popupText ?? "#ffffff";
  const botaoFundo = s.popupBtnBg ?? "#ffffff";
  const botaoTexto = s.popupBotao?.cor ?? fundo;
  const tituloGrande = (s.popupTitulo?.tamanho ?? 20) >= 24 || ((s.popupTitulo?.tamanho ?? 20) >= 18.66 && (s.popupTitulo?.peso ?? 900) >= 700);
  const pares: [string | undefined, string | undefined, number, string][] = [
    [s.popupTitulo?.cor ?? texto, fundo, tituloGrande ? CONTRASTE_GRANDE : CONTRASTE_TEXTO, "o título e o fundo do popup"],
    [s.popupCorpo?.cor ?? texto, fundo, CONTRASTE_TEXTO, "o texto e o fundo do popup"],
    [botaoTexto, botaoFundo, CONTRASTE_TEXTO, "o texto do botão e o fundo do botão"],
    [botaoFundo, fundo, CONTRASTE_GRANDE, "o botão e o fundo do popup"],
  ];
  const avisos: string[] = [];
  for (const [a, b, minimo, onde] of pares) {
    const razao = razaoContraste(a, b);
    if (razao !== null && razao < minimo) avisos.push(`Contraste baixo entre ${onde}: ${formatarRazao(razao)}, abaixo do mínimo de ${formatarRazao(minimo)}. Troque uma das cores para facilitar a leitura.`);
  }
  return avisos;
}

export const CTX_PREVIA = { name: "", setName: () => {}, advance: () => {}, funnelSlug: "previa", preview: true } as unknown as StepCtx;

function PopupEstiloFields({ s, p }: { s: RouletteStep; p: (patch: Partial<RouletteStep>) => void }) {
  const fundoTema = useContext(TemaFunilContext);
  const [previa, setPrevia] = useState(0);
  const avisos = avisosContraste(s, fundoTema);
  const premio = s.segments[s.winningIndex] ?? s.segments[0];
  return (
    <div className="space-y-3">
      <div className="grid gap-2">
        <TipografiaFields titulo="Título do popup" valor={s.popupTitulo} padraoTamanho={20} padraoCor={s.popupText ?? "#ffffff"} onChange={(v) => p({ popupTitulo: v })} />
        <TipografiaFields titulo="Texto do popup" valor={s.popupCorpo} padraoTamanho={14} padraoCor={s.popupText ?? "#ffffff"} onChange={(v) => p({ popupCorpo: v })} />
        <TipografiaFields titulo="Texto do botão" valor={s.popupBotao} padraoTamanho={15} comCor={false} onChange={(v) => p({ popupBotao: v })} />
      </div>
      <Grid>
        <Field label="Entrada do popup">
          <WorkspaceSelect label="Entrada do popup" value={s.popupEntrada ?? "mola"} onChange={(v) => p({ popupEntrada: v === "mola" ? undefined : v as RouletteStep["popupEntrada"] })} options={ENTRADAS_POPUP} />
        </Field>
        <div className="flex items-end pb-2"><Toggle label="Confete na vitória" value={s.popupConfete !== false} onChange={(v) => p({ popupConfete: v ? undefined : false })} /></div>
      </Grid>
      {avisos.length ? (
        <ul role="status" className="space-y-1 rounded-md bg-amber-50 px-2.5 py-2 text-[11px] font-semibold leading-snug text-amber-900 ring-1 ring-amber-200">
          {avisos.map(aviso => <li key={aviso}>{aviso}</li>)}
        </ul>
      ) : null}
      <div className="rounded-lg border border-neutral-200 bg-white p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-neutral-600">Pré-visualização</span>
          <button type="button" onClick={() => setPrevia(v => v + 1)} className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold">
            {previa ? "Ver a entrada de novo" : "Mostrar popup"}
          </button>
        </div>
        {previa ? (
          <div key={previa} className="mt-2 flex justify-center rounded-lg bg-black/55 px-4 py-6" style={{ ["--q-primary" as string]: fundoTema || "#1d4f88" }}>
            <CartaoPremio step={s} premio={premio} ctx={CTX_PREVIA} destino={linkSeguro(s.winCtaUrl, s.winCtaMensagem)}
              onBotao={() => {}} rodape={s.popupAutoRedirect ? `Redirecionando em ${s.popupAutoRedirectSeconds ?? ROULETTE_REDIRECT_SECONDS_DEFAULT} s…` : undefined} reduzir={false} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** "Testar som": toca os arquivos escolhidos; sem arquivo, os sons padrão. */
export function testarSom(giro?: string, vitoria?: string) {
  const tocarVitoria = () => { if (vitoria) void new Audio(vitoria).play().catch(() => playWin()); else playWin(); };
  if (!giro) { playSpinTicks(1400, 12); setTimeout(tocarVitoria, 1500); return; }
  // com arquivo, a vitória toca quando o som do giro termina, como no funil
  const audio = new Audio(giro);
  audio.onended = tocarVitoria;
  audio.play().catch(() => { playSpinTicks(1400, 12); setTimeout(tocarVitoria, 1500); });
}

/** Editor de campos da lâmina selecionada — varia por tipo (estilo inlead). */
export default function StepEditor({ step, onChange, ultimaEtapa }: { step: Step; onChange: (patch: Partial<Step>) => void; ultimaEtapa?: boolean }) {
  // Feedback do botão "Salvar" do movimento da roleta. Volta a false a cada
  // mudança, para não ficar dizendo "Salvo" sobre algo que já mudou depois.
  const [salvoRoleta, setSalvoRoleta] = useState(false);
  /**
   * Intensidade SUGERIDA de cada modo da roleta. Vive só no painel: o
   * "Surpreenda-me" sorteia todos de uma vez e o Luca testa um por um clicando
   * nos cards — só o card clicado vai para a lâmina. Sem esse estado, sortear
   * todos gravaria seis configurações que ele ainda não ouviu.
   */
  const [sugestoes, setSugestoes] = useState<Record<string, number>>({});
  /**
   * Sugestão do modo "Personalizado". Ele não tem régua — o que se sorteia são
   * os valores crus dentro dos limites de cada controle, e por isso precisa de
   * um estado próprio em vez de caber no mapa de intensidades.
   */
  const [sugestaoCustom, setSugestaoCustom] = useState<typeof PARAMS_PADRAO_ROLETA | null>(null);
  const p = (patch: Partial<Step>) => onChange(patch);
  // No construtor de lâminas, o que é do popup sai do editor da roleta e vai
  // para o componente "Popup da vitória" (pedido do Luca, 26/11). Sem o
  // provedor, `popupFora` é null e os campos do popup ficam aqui, como antes.
  const popupFora = useContext(PopupDaVitoriaContext);

  const fields = ((): React.ReactNode => {
  switch (step.type) {
    case "roulette": {
      const s = step as RouletteStep;
      const patchSeg = (i: number, patch: Partial<RouletteSegment>) =>
        p({ segments: s.segments.map((x, k) => (k === i ? { ...x, ...patch } : x)) } as Partial<Step>);
      const setWinner = (i: number) =>
        p({
          winningIndex: i,
          ...(s.mode === "retry" && s.retryIndex === i
            ? { retryIndex: s.segments.findIndex((_, k) => k !== i) }
            : {}),
          segments: s.segments.map((x, k) => ({ ...x, win: k === i })),
        } as Partial<Step>);
      const sound = s.sound ?? { enabled: false };
      return (
        <div className="space-y-4">
          <Grid>
            <Field label="Título" full><HtmlField value={s.title} onChange={(v) => p({ title: v } as Partial<Step>)} /></Field>
            <Field label="Subtítulo" full><HtmlField value={s.subtitle} onChange={(v) => p({ subtitle: v } as Partial<Step>)} /></Field>
            <Field label="Imagem do miolo"><ImageField value={s.centerImage} onChange={(v) => p({ centerImage: v } as Partial<Step>)} /></Field>
            <Field label="Modo">
              <Select value={s.mode ?? "always"} onChange={(v) => {
                if (v === "retry") {
                  const first = s.retryIndex != null && s.retryIndex !== s.winningIndex
                    ? s.retryIndex
                    : Math.max(0, s.segments.findIndex((seg, i) => i !== s.winningIndex && /tente|novamente|outra vez/i.test(seg.label)) >= 0
                      ? s.segments.findIndex((seg, i) => i !== s.winningIndex && /tente|novamente|outra vez/i.test(seg.label))
                      : s.segments.findIndex((_, i) => i !== s.winningIndex));
                  p({ mode: v, retryIndex: first } as Partial<Step>);
                } else {
                  p({ mode: v } as Partial<Step>);
                }
              }} options={[
                { value: "always", label: "Sempre vence" },
                { value: "random", label: "Sorteio real" },
                { value: "retry", label: "Tente novamente" },
              ]} />
            </Field>
            <Field label="Estilo (modelo da roleta)">
              <WorkspaceSelect label="Estilo da roleta" value={s.style ?? "soft"} onChange={(v) => p({ style: v } as Partial<Step>)} options={ROULETTE_STYLES.map((st) => ({ value: st.id, label: st.name }))} />
            </Field>
            {/* Texto DENTRO das fatias. Era fixo em 11 nos dois motores, então
                prêmio de nome longo cabia mal e não havia como ajustar. */}
            <Field label="Tamanho máximo do texto nas fatias">
              <input type="number" min={7} max={20} placeholder="Automático" value={s.labelSize ?? ""}
                onChange={(e) => p({ labelSize: e.target.value === "" ? undefined : Math.min(20, Math.max(7, Number(e.target.value))) } as Partial<Step>)}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm" aria-describedby="roleta-tamanho-ajuda" />
              <span id="roleta-tamanho-ajuda" className="mt-1 block text-[11px] leading-snug text-neutral-500">O texto cresce até esse tamanho se couber na fatia e diminui se não couber. Vazio: o maior que couber.</span>
            </Field>
            <Field label="Tipo de roleta">
              <WorkspaceSelect label="Tipo de roleta" value={s.engine ?? "classica"} onChange={(v) => p({ engine: v } as Partial<Step>)} options={ROULETTE_ENGINES.map((e) => ({ value: e.id, label: e.name }))} />
            </Field>
          </Grid>

          {s.mode === "retry" ? (
            <Field label="Fatia do primeiro giro">
              <Select
                value={String(s.retryIndex ?? "")}
                onChange={(v) => p({ retryIndex: Number(v) } as Partial<Step>)}
                options={s.segments.flatMap((seg, i) => i === s.winningIndex ? [] : [{ value: String(i), label: seg.label || `Fatia ${i + 1}` }])}
              />
              <p className="mt-1 text-[11px] text-neutral-500">No segundo giro, a roleta cai no segmento marcado como prêmio.</p>
            </Field>
          ) : null}

          {/* RESGATE PELO CRM — com o campo preenchido e `?lid={id|leadId}` no link
              do fluxo, quem já mandou a mensagem do prêmio não vê o popup de novo. */}
          <Grid>
            <Field label="Campo do CRM que marca o resgate">
              <Text value={s.resgateCampo} onChange={(v) => p({ resgateCampo: v.trim() || undefined } as Partial<Step>)} placeholder="ex.: UPSELL_OFERTA_ENVIADA_EM" />
              <p className="mt-1 text-[11px] text-neutral-500">Precisa do <code>?lid=&#123;id|leadId&#125;</code> no link enviado pela DataCrazy. Vazio = não consulta.</p>
            </Field>
            <Field label="Resgate vale por (dias)">
              <Num value={s.resgateDias ?? 7} onChange={(v) => p({ resgateDias: Math.min(60, Math.max(1, v)) } as Partial<Step>)} />
            </Field>
          </Grid>

          {/* POPUP "TENTE NOVAMENTE" — abre quando o 1º giro para na fatia acima;
              o botão dele já dispara o 2º giro. */}
          {s.mode === "retry" ? (
            <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-3">
              <p className="mb-2 text-[11px] leading-snug text-neutral-600">
                <b>Popup &quot;Tente novamente&quot;</b>: aparece quando o 1º giro para na fatia acima. O botão dele já gira de novo,
                agora no prêmio. Fundo e texto seguem as cores do popup de prêmio.
              </p>
              <Grid>
                <Field label="Título do popup"><Text value={s.retryTitle} onChange={(v) => p({ retryTitle: v || undefined } as Partial<Step>)} placeholder="Tente novamente" /></Field>
                <Field label="Texto do popup"><Text value={s.retryBody} onChange={(v) => p({ retryBody: v || undefined } as Partial<Step>)} placeholder="Você ainda tem uma última chance" /></Field>
                <Field label="Botão do popup"><Text value={s.retryCta} onChange={(v) => p({ retryCta: v || undefined } as Partial<Step>)} placeholder="Clique aqui para girar novamente" /></Field>
                <Field label="Cor do botão (vazio = laranja)">
                  <div className="flex items-center gap-2">
                    <ColorField value={s.retryBtnBg || "#ff9f1c"} onChange={(v) => p({ retryBtnBg: v } as Partial<Step>)} className="h-9 w-10 shrink-0" label="Cor do botão do popup Tente novamente" />
                    {s.retryBtnBg ? (
                      <button type="button" onClick={() => p({ retryBtnBg: undefined } as Partial<Step>)} className="text-[11px] text-neutral-500 underline">voltar ao laranja</button>
                    ) : null}
                  </div>
                </Field>
              </Grid>
            </div>
          ) : null}

          {/* O tipo muda só a ANIMAÇÃO: sorteio, trava de 24 h e prêmios são os
              mesmos nos dois motores. */}

          {/* MESMOS CARDS DO /lab/roleta. Um <select> escondia o que cada estilo
              faz — aqui a descrição, o eixo e a régua ficam à vista, e a escolha
              é exatamente a que se ouve no laboratório.
              O card ATIVO é o do preset salvo na lâmina; mexer na régua de outro
              card também o seleciona (senão seria preciso clicar duas vezes). */}
          {/* CONTROLE DO MOTOR v3 — o painel que ficava solto na página do
              arquivo original mora aqui: quem calibra o drama é quem monta o
              funil, e o lead nunca pode ver esse controle. */}
          {s.engine === "fisica3" ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-3.5">
              <div className="flex items-center justify-between">
                <strong className="text-[13px] text-neutral-900">Quase não passa</strong>
                <label className="relative inline-block h-[26px] w-[46px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={s.quasePassa !== false}
                    onChange={(e) => p({ quasePassa: e.target.checked } as Partial<Step>)}
                    className="h-0 w-0 opacity-0"
                  />
                  <span className="absolute inset-0 rounded-full transition"
                    style={{ background: s.quasePassa !== false ? "#0a7d38" : "#ccc" }}>
                    <span className="absolute left-[3px] top-[3px] h-5 w-5 rounded-full bg-white shadow transition"
                      style={{ transform: s.quasePassa !== false ? "translateX(20px)" : "none" }} />
                  </span>
                </label>
              </div>
              <p className="my-1.5 text-[11.5px] leading-snug text-neutral-500">
                A roda equilibra em cima do pino, hesita e{" "}
                <b style={{ color: s.quasePassa !== false ? "#0a7d38" : "#c0392b" }}>
                  {s.quasePassa !== false
                    ? "passa — cai no prêmio escolhido"
                    : "volta — fica no prêmio anterior"}
                </b>
              </p>
              <div className="mt-2.5 flex items-center gap-2 text-[11px] text-neutral-400">
                <span className="shrink-0">menos hesitação</span>
                <input
                  type="range" min={-10} max={10}
                  value={s.hesitacao ?? 0}
                  onChange={(e) => p({ hesitacao: Number(e.target.value) } as Partial<Step>)}
                  className="flex-1 accent-orange-600"
                  aria-label="Hesitação sobre o pino"
                />
                <span className="shrink-0">mais</span>
                <b className="min-w-[22px] text-right text-[13px] text-neutral-900">{s.hesitacao ?? 0}</b>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-neutral-400">
                O pino é um morro de energia. A régua aproxima a força da roda do
                exato ponto de virada: quanto mais alta, mais tempo ela morre em
                cima do pino antes de decidir.
              </p>
            </div>
          ) : null}

          {s.engine === "interativa" ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-400">
                Movimento — escolha e ajuste a intensidade
              </p>
              <div className="mt-2.5 grid gap-2">
                {PRESETS_ROLETA.filter((pr) => pr.nome !== "Personalizado").map((pr) => {
                  const escolhido = (s.preset ?? PRESETS_ROLETA[0].nome) === pr.nome;
                  // O card ATIVO mostra o que está na lâmina; os outros mostram
                  // a sugestão sorteada (ou 0). Assim o "Surpreenda-me" propõe
                  // seis movimentos sem gravar nenhum.
                  const n = escolhido ? (s.intensidade ?? 0) : (sugestoes[pr.nome] ?? 0);
                  const sugerido = !escolhido && sugestoes[pr.nome] !== undefined;
                  return (
                    <div key={pr.nome}
                      className={`rounded-lg border p-2.5 transition ${
                        escolhido ? "border-neutral-900 bg-neutral-900 text-white"
                        : sugerido ? "border-orange-300 bg-orange-50/40" : "border-neutral-200"}`}>
                      <button type="button"
                        onClick={() => p({ preset: pr.nome, intensidade: n } as Partial<Step>)}
                        className="block w-full text-left">
                        <span className="block text-xs font-bold">
                          {pr.nome}
                          {sugerido ? <span className="ml-1 font-normal text-[10px] text-orange-600">sugerido — clique para ouvir</span> : null}
                        </span>
                        <span className={`block text-[11px] leading-snug ${escolhido ? "text-neutral-300" : "text-neutral-500"}`}>
                          {pr.desc}
                        </span>
                      </button>
                      <p className="mt-2 text-[10px] text-neutral-400">{pr.eixo}</p>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="w-6 shrink-0 text-[10px] text-neutral-400">−10</span>
                        <span className="relative flex-1">
                          <span className={`pointer-events-none absolute left-1/2 top-1/2 h-3 w-px -translate-x-1/2 -translate-y-1/2 ${escolhido ? "bg-neutral-600" : "bg-neutral-300"}`} />
                          <input type="range" min={-10} max={10} step={1} value={n}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setSugestoes((o) => ({ ...o, [pr.nome]: v }));
                              // mexer na régua já escolhe o card: evita ter de
                              // ajustar e depois clicar para valer
                              p({ preset: pr.nome, intensidade: v } as Partial<Step>);
                              setSalvoRoleta(false);
                            }}
                            onDoubleClick={() => {
                              setSugestoes((o) => ({ ...o, [pr.nome]: 0 }));
                              p({ preset: pr.nome, intensidade: 0 } as Partial<Step>);
                            }}
                            className="relative w-full accent-orange-500"
                            title="arraste para os lados · duplo clique volta ao 0" />
                        </span>
                        <span className="w-6 shrink-0 text-right text-[10px] text-neutral-400">+10</span>
                        <b className={`w-8 shrink-0 rounded px-1 py-0.5 text-center text-[11px] tabular-nums ${
                          n === 0 ? (escolhido ? "bg-neutral-700 text-neutral-300" : "bg-neutral-100 text-neutral-500") : "bg-orange-500 text-white"
                        }`}>{n > 0 ? `+${n}` : n}</b>
                      </div>
                    </div>
                  );
                })}
                {/* PERSONALIZADO — abre os controles crus. Diferente dos outros
                    cards, ele não tem régua: aqui não há característica para
                    amplificar, os valores são o próprio ajuste. */}
                {(() => {
                  const custom = (s.preset ?? PRESETS_ROLETA[0].nome) === "Personalizado";
                  // sorteado e ainda não ouvido: mostra a proposta, não o que está salvo
                  const sugCustom = !custom && sugestaoCustom !== null;
                  const pv = custom ? (s.paramsRoleta ?? PARAMS_PADRAO_ROLETA) : (sugestaoCustom ?? PARAMS_PADRAO_ROLETA);
                  const setPv = (patch: Partial<typeof pv>) => {
                    p({ preset: "Personalizado", paramsRoleta: { ...pv, ...patch } } as Partial<Step>);
                    setSalvoRoleta(false);
                  };
                  const fino = (
                    k: keyof typeof pv, min: number, max: number, passo: number,
                    rotulo: string, menos: string, mais: string,
                  ) => (
                    <div key={k} className="border-t border-neutral-100 pt-2 first:border-0 first:pt-0">
                      <div className="flex items-baseline justify-between">
                        <span className="text-[11px] font-semibold text-neutral-700">{rotulo}</span>
                        <b className="text-[11px] tabular-nums">{pv[k] as number}</b>
                      </div>
                      <input type="range" min={min} max={max} step={passo} value={pv[k] as number}
                        onChange={(e) => setPv({ [k]: Number(e.target.value) } as Partial<typeof pv>)}
                        className="mt-1 w-full accent-neutral-900" />
                      <div className="flex justify-between text-[10px] text-neutral-400">
                        <span>← {menos}</span><span>{mais} →</span>
                      </div>
                    </div>
                  );
                  return (
                    <div className={`rounded-lg border p-2.5 transition ${
                      custom ? "border-neutral-900 bg-neutral-900 text-white"
                      : sugCustom ? "border-orange-300 bg-orange-50/40" : "border-neutral-200"}`}>
                      <button type="button"
                        onClick={() => p({ preset: "Personalizado", paramsRoleta: pv } as Partial<Step>)}
                        className="block w-full text-left">
                        <span className="block text-xs font-bold">
                          Personalizado {custom ? "▾" : "▸"}
                          {sugCustom ? <span className="ml-1 font-normal text-[10px] text-orange-600">sugerido — clique para ouvir</span> : null}
                        </span>
                        <span className={`block text-[11px] leading-snug ${custom ? "text-neutral-300" : "text-neutral-500"}`}>
                          {sugCustom
                            ? `${pv.voltas} voltas · ${pv.duracaoAlvo}s · recuo ${pv.overshoot}°${pv.pegHang ? " · para no pino" : ""}`
                            : "Abre os controles finos. Parte do padrão e é só ajustar."}
                        </span>
                      </button>
                      {custom ? (
                        <div className="mt-2 space-y-2 rounded-lg bg-white p-2.5 text-neutral-900">
                          {fino("voltas", 2, 10, 1, "Quantas voltas ela dá", "curto", "longo")}
                          {fino("duracaoAlvo", 2, 8, 0.2, "Duração do giro (s)", "2 s", "8 s")}
                          {fino("limiarCatraca", 60, 400, 10, "Quando o suspense começa", "só no fim", "bem antes")}
                          {fino("pedagio", 0, 40, 1, "Força com que o pino segura", "escorrega", "agarra")}
                          {fino("overshoot", 0, 20, 1, "Quanto ela passa do ponto", "sem recuo", "recua muito")}
                          {fino("amortecimento", 2, 20, 0.5, "Quanto ela balança no fim", "balança", "firme")}
                          {fino("rigidez", 40, 300, 10, "Força do encaixe final", "molenga", "seco")}
                          <label className="flex cursor-pointer items-start justify-between gap-2 border-t border-neutral-100 pt-2 text-[11px]">
                            <span>
                              <b className="text-neutral-700">Parar em cima do pino</b>
                              <span className="mt-0.5 block leading-snug text-neutral-500">
                                Equilibra na divisória, hesita e tomba.
                              </span>
                            </span>
                            <input type="checkbox" checked={pv.pegHang}
                              onChange={(e) => setPv({ pegHang: e.target.checked })}
                              className="mt-0.5 h-4 w-4 shrink-0 accent-neutral-900" />
                          </label>
                          <button type="button" onClick={() => setPv(PARAMS_PADRAO_ROLETA)}
                            className="text-[10px] text-neutral-400 underline">restaurar padrão</button>
                        </div>
                      ) : null}
                    </div>
                  );
                })()}
              </div>

              <div className="mt-2.5 flex gap-2">
                {/* SURPREENDA-ME: sorteia TODOS os modos de uma vez, sem gravar
                    nenhum. Vira uma bateria de seis propostas para ouvir uma a
                    uma; só a que for clicada entra na lâmina. */}
                <button type="button"
                  onClick={() => {
                    const novas: Record<string, number> = {};
                    for (const pr of PRESETS_ROLETA) {
                      if (pr.nome === "Personalizado") continue;
                      novas[pr.nome] = Math.floor(Math.random() * 21) - 10; // -10..+10
                    }
                    setSugestoes(novas);
                    // "Personalizado" não tem régua: sorteia os valores CRUS,
                    // cada um dentro do próprio limite. `passo` respeita a casa
                    // decimal de cada controle (duração vai de 0,2 em 0,2).
                    const sorteia = (min: number, max: number, passo: number) => {
                      const casas = Math.round((max - min) / passo);
                      return Math.round((min + Math.floor(Math.random() * (casas + 1)) * passo) * 10) / 10;
                    };
                    setSugestaoCustom({
                      voltas: sorteia(3, 9, 1),
                      duracaoAlvo: sorteia(2.6, 6.4, 0.2),
                      limiarCatraca: sorteia(80, 380, 10),
                      pedagio: sorteia(4, 38, 1),
                      rigidez: sorteia(60, 280, 10),
                      amortecimento: sorteia(2.5, 16, 0.5),
                      overshoot: sorteia(0, 19, 1),
                      pegHang: Math.random() < 0.3, // hesitação é tempero, não regra
                    });
                    setSalvoRoleta(false);
                  }}
                  className="flex-1 rounded-lg border border-dashed border-neutral-300 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-50">
                  🎲 Surpreenda-me <span className="font-normal text-neutral-400">— sorteia os 6</span>
                </button>
                {/* SALVAR: guarda esta combinação como a preferida, no navegador.
                    A lâmina já recebe as mudanças na hora (é o funil que publica);
                    isto é para a PRÓXIMA roleta nascer com o mesmo movimento. */}
                <button type="button"
                  onClick={() => {
                    try {
                      localStorage.setItem("ct4-roleta-preferido", JSON.stringify({
                        preset: s.preset ?? PRESETS_ROLETA[0].nome,
                        intensidade: s.intensidade ?? 0,
                        params: s.paramsRoleta ?? null,
                      }));
                      setSalvoRoleta(true);
                    } catch { /* navegador sem storage: não impede publicar */ }
                  }}
                  className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                    salvoRoleta ? "bg-green-600 text-white" : "bg-neutral-900 text-white hover:bg-neutral-700"}`}>
                  {salvoRoleta ? "✓ Salvo" : "Salvar"}
                </button>
              </div>
              <p className="mt-1.5 text-center text-[10px] leading-relaxed text-neutral-400">
                <b>Surpreenda-me</b> sorteia os 6 de uma vez — clique em cada um para ouvir no
                preview. Só o clicado entra na lâmina.
                <br />0 = estilo puro · duplo clique na régua volta ao 0 ·{" "}
                <b>Salvar</b> guarda o escolhido como seu padrão para as próximas roletas
              </p>
            </div>
          ) : null}
          <Field label="Fundo da etapa"><BgField value={s.background} onChange={(v) => p({ background: v } as Partial<Step>)} /></Field>
          <div>
            <span className="mb-1 block text-xs font-semibold text-neutral-500">Segmentos (marque o vencedor)</span>
            <div className="space-y-2">
              {s.segments.map((seg, i) => (
                <div key={i} className={`rounded-lg border p-2 ${s.winningIndex === i ? "border-emerald-400 bg-emerald-50/60" : "border-neutral-200"}`}>
                <div className="flex items-center gap-2">
                  {/* O CHECK é quem decide o prêmio — nos dois modos do motor v3.
                      Radio e não caixa: duas fatias marcadas deixariam a roleta
                      sem saber qual entregar. A linha marcada ganha fundo verde
                      porque antes era um ponto cinza sem rótulo. */}
                  <label className="flex shrink-0 cursor-pointer flex-col items-center gap-0.5" title="Esta fatia é o prêmio">
                    <input type="radio" name="winner" checked={s.winningIndex === i} onChange={() => setWinner(i)} className="ct-editor-radio" aria-label={`Marcar ${seg.label || `fatia ${i + 1}`} como prêmio`} />
                    <span className={`text-[9px] font-bold uppercase leading-none ${s.winningIndex === i ? "text-emerald-700" : "text-neutral-400"}`}>prêmio</span>
                  </label>
                  <ColorField value={seg.color} onChange={(v) => patchSeg(i, { color: v })} className="h-8 w-9" label="Cor da fatia" />
                  {/* cor do TEXTO desta fatia; vazio = a de sempre do motor */}
                  <ColorField value={seg.labelCor || "#ffffff"} onChange={(v) => patchSeg(i, { labelCor: v })} className="h-8 w-9" label="Cor do texto da fatia" />
                  <input className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm" value={seg.label} onChange={(e) => patchSeg(i, { label: e.target.value })} />
                  {/* Emoji do POPUP deste prêmio. Já existia no dado (era como o
                      🎁 chegou lá), mas não tinha campo — para trocá-lo era
                      preciso mexer no banco. Vazio = 🎉; um espaço = sem emoji. */}
                  <input
                    className="w-12 shrink-0 rounded-lg border border-neutral-300 px-2 py-2 text-center text-lg"
                    value={seg.emoji ?? ""}
                    onChange={(e) => patchSeg(i, { emoji: e.target.value || undefined })}
                    placeholder="🎉" maxLength={4}
                    title="Emoji do popup deste prêmio (vazio = 🎉)"
                    aria-label="Emoji do popup"
                  />
                  {/* tamanho SÓ desta fatia: vazio = herda o da lâmina. Existe
                      porque um nome longo dividindo a roda com nomes curtos
                      obrigaria a encolher todos por causa de um. */}
                  <input
                    type="number" min={6} max={20} placeholder={s.labelSize ? String(s.labelSize) : "auto"}
                    value={seg.labelSize ?? ""}
                    onChange={(e) => patchSeg(i, { labelSize: e.target.value === "" ? undefined : Math.min(20, Math.max(6, Number(e.target.value))) })}
                    title="Tamanho máximo do texto desta fatia (vazio = usa o da lâmina). O texto cresce até ele se couber e diminui se não couber."
                    aria-label={`Tamanho máximo do texto de ${seg.label || `fatia ${i + 1}`}`}
                    className="w-14 shrink-0 rounded-lg border border-neutral-300 px-2 py-2 text-center text-sm"
                  />
                  <button type="button" onClick={() => p({ segments: s.segments.filter((_, k) => k !== i), winningIndex: Math.min(s.winningIndex, s.segments.length - 2) } as Partial<Step>)} disabled={s.segments.length <= 2} className="shrink-0 text-sm text-red-500 disabled:opacity-30">✕</button>
                </div>

                {/* ARTE DA FATIA — só no motor v3, que é quem sabe desenhá-la.
                    Quando há imagem ela ocupa o lugar do texto, então tamanho e
                    rotação só aparecem depois de escolhida: campos vazios em
                    seis fatias transformariam o painel num formulário. */}
                {s.engine === "fisica3" ? (
                  <div className="mt-2 border-t border-neutral-200/70 pt-2">
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-400">
                      Arte da fatia (entra no lugar do texto)
                    </span>
                    <ImageField value={seg.imagem} onChange={(v) => patchSeg(i, { imagem: v || undefined })} />
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {/* Tamanho só existe para a arte: o corpo do texto tem o
                          campo "Tam" próprio, na linha de cima. */}
                      {seg.imagem ? (
                        <label className="flex items-center gap-1.5 text-[11px] text-neutral-500">
                          <span className="shrink-0">Tamanho</span>
                          <input
                            type="range" min={60} max={260} step={5}
                            value={seg.imagemTamanho ?? 165}
                            onChange={(e) => patchSeg(i, { imagemTamanho: Number(e.target.value) })}
                            className="w-full accent-neutral-900" aria-label="Tamanho da arte" />
                          <b className="w-8 shrink-0 text-right tabular-nums text-neutral-800">{seg.imagemTamanho ?? 165}</b>
                        </label>
                      ) : null}
                      {/* GIRAR vale para os dois: com arte gira a arte, sem arte
                          gira o texto. Mesma régua, porque para quem monta é a
                          mesma pergunta — "como isto fica na fatia?". */}
                      <label className={`flex items-center gap-1.5 text-[11px] text-neutral-500 ${seg.imagem ? "" : "col-span-2"}`}>
                        <span className="shrink-0">Girar {seg.imagem ? "arte" : "texto"}</span>
                        <input
                          type="range" min={-180} max={180} step={5}
                          value={(seg.imagem ? seg.imagemRotacao : seg.labelRotacao) ?? 0}
                          onChange={(e) => patchSeg(i, seg.imagem
                            ? { imagemRotacao: Number(e.target.value) }
                            : { labelRotacao: Number(e.target.value) })}
                          className="w-full accent-neutral-900"
                          aria-label={seg.imagem ? "Rotação da arte" : "Rotação do texto"} />
                        <b className="w-8 shrink-0 text-right tabular-nums text-neutral-800">
                          {(seg.imagem ? seg.imagemRotacao : seg.labelRotacao) ?? 0}°
                        </b>
                      </label>
                    </div>
                  </div>
                ) : null}
                </div>
              ))}
              <button type="button" onClick={() => p({ segments: [...s.segments, { label: "Novo", color: "#f4c69b" }] } as Partial<Step>)} className="rounded-md bg-neutral-900 px-2 py-1 text-xs font-semibold text-white">+ Segmento</button>
            </div>
          </div>
          <Grid>
            {/* Qual fatia fica sob o ponteiro ANTES de girar. Vinha só no editor
                duplicado do LayersBuilder; entrou aqui para o construtor layers
                poder usar este editor sem perder o campo. */}
            <Field label="Fatia parada (antes de girar)">
              <Select value={String(s.initialIndex ?? 0)} onChange={(v) => p({ initialIndex: Number(v) } as Partial<Step>)}
                options={s.segments.map((seg, i) => ({ value: String(i), label: `${i + 1}. ${(seg.label || "").replace(/<[^>]+>/g, "").slice(0, 22)}` }))} />
            </Field>
            {/* O GIRAR não vira bloco solto: ele dispara o giro, se desabilita
                durante ele e troca o próprio texto. Então texto e cor moram
                juntos aqui, onde o botão já é configurado. */}
            <Field label="Botão (girar)">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></div>
                <ColorField
                  value={s.ctaCor || "#ea580c"}
                  onChange={(v) => p({ ctaCor: v } as Partial<Step>)}
                  className="h-9 w-10 shrink-0" label="Cor do botão de girar"
                />
                {s.ctaCor ? (
                  <button
                    type="button" onClick={() => p({ ctaCor: undefined } as Partial<Step>)}
                    title="Voltar à cor da paleta do funil"
                    className="shrink-0 text-[11px] text-neutral-400 underline hover:text-neutral-700"
                  >paleta</button>
                ) : null}
              </div>
            </Field>
            {popupFora ? null : (
              <>
                <BotaoResultadoFields s={s} p={(patch) => p(patch as Partial<Step>)} />
                <Field label="Título da vitória" full><HtmlField value={s.winTitle} onChange={(v) => p({ winTitle: v } as Partial<Step>)} /></Field>
                <Field label="Texto da vitória" full><HtmlField value={s.winBody} onChange={(v) => p({ winBody: v } as Partial<Step>)} /></Field>
              </>
            )}
          </Grid>
          {popupFora ? (
            <div className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-3">
              <span className="min-w-0 flex-1">
                <strong className="block text-sm text-neutral-800">Popup da vitória</strong>
                <span className="block text-[11px] leading-snug text-neutral-500">Título, texto, emoji, confete, som, botão e redirecionamento.</span>
              </span>
              <button type="button" onClick={popupFora.abrir} className="shrink-0 rounded-lg border border-neutral-300 px-3 py-2 text-xs font-semibold hover:bg-neutral-50">Editar</button>
            </div>
          ) : null}
          {popupFora ? null : (<>
          <div className="rounded-xl bg-neutral-50 p-3">
            <Toggle label="Efeito sonoro" value={sound.enabled} onChange={(v) => p({ sound: { ...sound, enabled: v } } as Partial<Step>)} />
            {sound.enabled ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <p className="col-span-full text-[11px] text-neutral-500">Sem arquivo, a roleta usa os sons padrão. Se um arquivo falhar no celular da pessoa, o som padrão entra no lugar.</p>
                <AudioField rotulo="Som do giro" value={sound.tickUrl} onChange={(v) => p({ sound: { ...sound, tickUrl: v } } as Partial<Step>)} />
                <AudioField rotulo="Som da vitória" value={sound.winUrl} onChange={(v) => p({ sound: { ...sound, winUrl: v } } as Partial<Step>)} />
                {sound.tickUrl ? (
                  <div className="col-span-full">
                    <Toggle label="Terminar o giro junto com o som do giro" value={sound.sincronizar ?? false} onChange={(v) => p({ sound: { ...sound, sincronizar: v || undefined } } as Partial<Step>)} />
                    <p className="mt-1 text-[11px] leading-snug text-neutral-500">O giro dura o mesmo que o áudio (de 2 a 15 s). Na roleta clássica o fim bate certinho; na interativa e na v3, que desaceleram com física, fica próximo.</p>
                  </div>
                ) : null}
                <div className="col-span-full flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => testarSom(sound.tickUrl, sound.winUrl)} className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold">Testar som</button>
                  <a href="https://pixabay.com/sound-effects/search/roulette/" target="_blank" rel="noreferrer" className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold">Buscar som de giro ↗</a>
                  <a href="https://pixabay.com/sound-effects/search/win/" target="_blank" rel="noreferrer" className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold">Buscar som de vitória ↗</a>
                </div>
              </div>
            ) : null}
          </div>

          {/* POPUP DE PRÊMIO — mesmo liga/desliga da raspadinha. Desligado por
              padrão: as roletas publicadas não podem ganhar uma tela nova por
              conta de um campo que ninguém marcou. */}
          <div className="rounded-xl bg-neutral-50 p-3">
            <Toggle label="Popup de prêmio" value={s.popupEnabled ?? false} onChange={(v) => p({ popupEnabled: v } as Partial<Step>)} />
            {/* REDIRECIONAMENTO AUTOMÁTICO — logo abaixo de "Popup de prêmio", onde o
                Luca pediu (25/11), e visível com o popup ligado ou desligado: os
                dois são independentes. */}
            <RedirecionamentoFields s={s} p={(patch) => p(patch as Partial<Step>)} ultimaEtapa={ultimaEtapa} />
            {s.popupEnabled ? (
              <div className="mt-3 space-y-3">
                <p className="text-[11px] text-neutral-500">
                  Exibido ao final do giro, com o conteúdo da vitória.
                </p>

                <Grid>
                  <Field label="Fundo do popup">
                    <div className="flex items-center gap-2">
                      <ColorField value={s.popupBg ?? ""} onChange={(v) => p({ popupBg: v || undefined } as Partial<Step>)} allowEmpty className="h-9 w-12 shrink-0" label="Fundo do popup" />
                      {s.popupBg ? <button type="button" onClick={() => p({ popupBg: undefined } as Partial<Step>)} className="text-[11px] text-neutral-500 underline">cor do funil</button> : <span className="text-[11px] text-neutral-400">cor do funil</span>}
                    </div>
                  </Field>
                  <Field label="Cor do texto"><ColorField value={s.popupText ?? "#ffffff"} onChange={(v) => p({ popupText: v } as Partial<Step>)} label="Cor do texto" /></Field>
                  <Field label="Fundo do botão"><ColorField value={s.popupBtnBg ?? "#ffffff"} onChange={(v) => p({ popupBtnBg: v } as Partial<Step>)} label="Fundo do botão" /></Field>
                  {/* Cor do texto do botão, ao lado do fundo dele. Antes ficava
                      só em "Texto do botão", num seletor que não abria. */}
                  <Field label="Texto do botão">
                    <div className="flex items-center gap-2">
                      <ColorField value={s.popupBotao?.cor ?? ""} allowEmpty className="h-9 w-12 shrink-0" label="Cor do texto do botão"
                        onChange={(v) => p({ popupBotao: limparTipografia({ ...s.popupBotao, cor: v || undefined }) } as Partial<Step>)} />
                      {s.popupBotao?.cor
                        ? <button type="button" onClick={() => p({ popupBotao: limparTipografia({ ...s.popupBotao, cor: undefined }) } as Partial<Step>)} className="text-[11px] text-neutral-500 underline">voltar ao padrão</button>
                        : <span className="text-[11px] text-neutral-400">padrão: a cor do fundo do popup</span>}
                    </div>
                  </Field>
                </Grid>

                <Field label="Imagem do popup (a capa do prêmio)">
                  <ImageField value={s.popupImagem} onChange={(v) => p({ popupImagem: v || undefined } as Partial<Step>)} />
                </Field>

                {/* A ordem só importa quando há imagem — com uma peça só, não há
                    o que reordenar, e a lista viraria enfeite. */}
                {s.popupImagem ? (
                  <div>
                    <span className="mb-1 block text-xs font-semibold text-neutral-500">
                      Ordem dentro do popup (arraste)
                    </span>
                    <OrdemPopup
                      ordem={(s.popupOrdem?.length ? s.popupOrdem : ["imagem", "texto"]) as PecaPopup[]}
                      onChange={(v) => p({ popupOrdem: v } as Partial<Step>)}
                    />
                    <p className="mt-1.5 text-[11px] leading-snug text-neutral-400">
                      O emoji fica sempre no topo e o botão sempre no fim — são a
                      moldura do popup.
                    </p>
                  </div>
                ) : null}

                <PopupEstiloFields s={s} p={(patch) => p(patch as Partial<Step>)} />
              </div>
            ) : null}
          </div>
          </>)}
        </div>
      );
    }
    case "scratch": {
      const s = step as ScratchStep;
      const sound = s.sound ?? { enabled: false };
      // migra a lâmina legada (1 card em prize/prizeEmoji) pra grade, sem perder conteúdo
      const cards: ScratchCard[] = s.cards?.length
        ? s.cards
        : [{ label: s.prize ?? "PRÊMIO", emoji: s.prizeEmoji, weight: 100, popupTitle: s.winTitle, popupBody: s.winBody }];
      const setCards = (next: ScratchCard[]) => p({ cards: next } as Partial<Step>);
      const patchCard = (i: number, patch: Partial<ScratchCard>) =>
        setCards(cards.map((c, k) => (k === i ? { ...c, ...patch } : c)));
      /** peso 100 no escolhido e 0 nos demais = "viciado" (sempre cai nele) */
      const viciar = (i: number) => setCards(cards.map((c, k) => ({ ...c, weight: k === i ? 100 : 0 })));
      const somaPesos = cards.reduce((a, c) => a + Math.max(0, Number(c.weight ?? 0)), 0);

      return (
        <div className="space-y-4">
          <Grid>
            <Field label="Título" full><HtmlField value={s.title} onChange={(v) => p({ title: v } as Partial<Step>)} /></Field>
            <Field label="Subtítulo" full><HtmlField value={s.subtitle} onChange={(v) => p({ subtitle: v } as Partial<Step>)} /></Field>
            <Field label="Texto da capa"><Text value={s.coverText} onChange={(v) => p({ coverText: v } as Partial<Step>)} /></Field>
            <Field label="Estilo da capa">
              <Select value={s.coverStyle ?? "solid"} onChange={(v) => p({ coverStyle: v } as Partial<Step>)}
                options={[{ value: "solid", label: "Cor sólida" }, { value: "gradient", label: "Degradê" }]} />
            </Field>
            <Field label={s.coverStyle === "gradient" ? "Cor da capa (início)" : "Cor da capa"}>
              <ColorField value={s.coverColor ?? "#b8b8b8"} onChange={(v) => p({ coverColor: v } as Partial<Step>)} label="Cor da capa" />
            </Field>
            {s.coverStyle === "gradient" ? (
              <Field label="Cor da capa (fim)">
                <ColorField value={s.coverColor2 ?? "#9c9c9c"} onChange={(v) => p({ coverColor2: v } as Partial<Step>)} label="Cor da capa (fim)" />
              </Field>
            ) : null}
            <Field label="Cor do texto da capa">
              <ColorField value={s.coverTextColor ?? "#000000"} onChange={(v) => p({ coverTextColor: v } as Partial<Step>)} label="Cor do texto da capa" />
            </Field>
            <Field label="Tamanho do texto da capa (px)">
              <input type="number" min={10} max={72} value={s.coverTextSize ?? 15}
                onChange={(e) => p({ coverTextSize: Number(e.target.value) } as Partial<Step>)}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
              <span className="mt-0.5 block text-[11px] text-neutral-400">O texto (com emoji) quebra linha sozinho.</span>
            </Field>
            <Field label="Colunas na grade">
              <Select value={String(s.columns ?? 2)} onChange={(v) => p({ columns: Number(v) } as Partial<Step>)}
                options={[{ value: "1", label: "1" }, { value: "2", label: "2" }, { value: "3", label: "3" }]} />
            </Field>
            <Field label="Raspar quanto p/ revelar (%)">
              <input type="number" min={5} max={90} value={s.revealPct ?? 25}
                onChange={(e) => p({ revealPct: Number(e.target.value) } as Partial<Step>)}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
            </Field>
          </Grid>

          {/* ── Prêmios (cards) ─────────────────────────────────────── */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <div>
                <span className="block text-xs font-semibold text-neutral-500">Prêmios da raspadinha</span>
                <span className="block text-[11px] text-neutral-400">
                  Soma dos pesos: {somaPesos} · peso <strong>100</strong> = sempre cai nele (viciado)
                </span>
              </div>
              <button type="button"
                onClick={() => setCards([...cards, { label: "NOVO PRÊMIO", color: "#a855f7", weight: 0, popupTitle: "Parabéns!", popupBody: "Você ganhou..." }])}
                className="rounded-md bg-neutral-900 px-2.5 py-1.5 text-xs font-semibold text-white">
                + Adicionar prêmio
              </button>
            </div>
            <div className="space-y-2">
              {cards.map((c, i) => (
                <div key={i} className="rounded-lg border border-neutral-200 p-2">
                  <div className="flex items-center gap-2">
                    <input type="radio" name="scratch-winner" title="Sempre cair neste (peso 100)"
                      checked={Number(c.weight ?? 0) >= 100} onChange={() => viciar(i)}
                      className="ct-editor-radio" aria-label={`Fixar ${c.label || `prêmio ${i + 1}`}`} />
                    <input className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
                      value={c.label} onChange={(e) => patchCard(i, { label: e.target.value })} placeholder="Copy do prêmio" />
                    <ColorField value={c.color ?? "#a855f7"} onChange={(v) => patchCard(i, { color: v })}
                      className="h-8 w-9" label="Cor do card" />
                    <input type="number" min={0} max={100} title="Peso (100 = viciado)" value={c.weight ?? 0}
                      onChange={(e) => patchCard(i, { weight: Number(e.target.value) })}
                      className="w-16 shrink-0 rounded-lg border border-neutral-300 px-2 py-2 text-sm" />
                    <button type="button" onClick={() => setCards(cards.filter((_, k) => k !== i))}
                      disabled={cards.length <= 1} className="shrink-0 text-sm text-red-500 disabled:opacity-30">✕</button>
                  </div>
                  <div className="mt-2 space-y-1.5 rounded-md bg-neutral-50 p-2">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-neutral-400">Popup de premiação</span>
                    <HtmlField value={c.popupTitle ?? ""} onChange={(v) => patchCard(i, { popupTitle: v })} />
                    <HtmlField value={c.popupBody ?? ""} onChange={(v) => patchCard(i, { popupBody: v })} rows={2} />
                    <input className="w-full rounded-lg border border-neutral-300 px-3 py-1.5 text-sm"
                      value={c.redeemUrl ?? ""} onChange={(e) => patchCard(i, { redeemUrl: e.target.value })}
                      placeholder="Link de resgate deste prêmio (opcional — sobrepõe o link geral)" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-neutral-50 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-500">Popup de premiação</span>
              <div className="flex items-center gap-2">
                <Toggle label="Ativar popup" value={s.popupEnabled ?? true} onChange={(v) => p({ popupEnabled: v } as Partial<Step>)} />
                {/* "1 raspagem por dispositivo" grava `ctf_scratch_<slug>_<id>` no
                    navegador e, uma vez raspado, a lâmina abre sempre revelada —
                    impossível testar de novo sem limpar isso à mão. */}
                <button type="button" title="Esquecer a raspagem já feita neste navegador e poder testar de novo"
                  onClick={() => {
                    try {
                      const alvos = Object.keys(localStorage).filter((k) => k.startsWith("ctf_scratch_") && k.endsWith(`_${s.id}`));
                      alvos.forEach((k) => localStorage.removeItem(k));
                      alert(alvos.length ? "Raspagem resetada. Recarregue o preview." : "Nada para resetar neste navegador.");
                    } catch { /* storage bloqueado */ }
                  }}
                  className="shrink-0 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-50">↺ Resetar</button>
              </div>
            </div>
            <span className="mb-2 block text-[11px] text-neutral-400">
              Desligado: os cards revelam, o prêmio fica em destaque com confete e som — só não aparece o painel.
            </span>
            <Grid>
              <Field label="Fundo do popup">
                <ColorField value={s.popupBg ?? "#16a34a"} onChange={(v) => p({ popupBg: v } as Partial<Step>)} label="Fundo do popup" />
              </Field>
              <Field label="Botão do popup">
                <ColorField value={s.popupBtnBg ?? "#ffffff"} onChange={(v) => p({ popupBtnBg: v } as Partial<Step>)} label="Botão do popup" />
              </Field>
              <Field label="Textos do popup">
                <ColorField value={s.popupText ?? "#ffffff"} onChange={(v) => p({ popupText: v } as Partial<Step>)} label="Textos do popup" />
              </Field>
              <Field label="Botão dentro do popup"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></Field>
            </Grid>
          </div>

          {/* ── Popup + botão ───────────────────────────────────────── */}
          <Field label="Fundo da lâmina (full-screen)" full>
            <BgField
              value={s.background}
              onChange={(v) => p({ background: v } as Partial<Step>)}
              onImagem={(css) => p({
                background: css,
                bgSize: "cover",
                bgPosition: "top center",  // mantém a arte de cima (logo) visível
                topSpacing: 170,           // desce o conteúdo pra não cobri-la
                titleShadow: true,         // texto legível sobre a imagem
                // texto claro: sobre arte escura o preto padrão some
                appearance: { ...(s.appearance ?? {}), titleColor: "#ffffff" },
              } as Partial<Step>)}
            />
          </Field>

          {s.background ? (
            <div className="rounded-xl bg-neutral-50 p-3">
              <span className="mb-1 block text-xs font-semibold text-neutral-500">Ajuste do fundo e do conteúdo</span>
              <span className="mb-2 block text-[11px] text-neutral-400">
                Imagem 16:9 numa tela 9:16 (celular): ancore no <strong>topo</strong> pra manter a arte de cima
                (logo) visível, e use o espaço no topo pra o conteúdo não cobri-la.
              </span>
              <Grid>
                <Field label="Encaixe da imagem">
                  <Select value={s.bgSize ?? "cover"} onChange={(v) => p({ bgSize: v } as Partial<Step>)}
                    options={[
                      { value: "cover", label: "Preencher (corta sobras)" },
                      { value: "contain", label: "Caber inteira" },
                      { value: "auto", label: "Tamanho original" },
                    ]} />
                </Field>
                <Field label="Ancorar em">
                  <Select value={s.bgPosition ?? "center"} onChange={(v) => p({ bgPosition: v } as Partial<Step>)}
                    options={[
                      { value: "top center", label: "Topo" },
                      { value: "center", label: "Centro" },
                      { value: "bottom center", label: "Rodapé" },
                    ]} />
                </Field>
                <Field label={`Espaço no topo: ${s.topSpacing ?? 0}px`} full>
                  <input type="range" min={0} max={400} step={10} value={s.topSpacing ?? 0}
                    onChange={(e) => p({ topSpacing: Number(e.target.value) } as Partial<Step>)}
                    className="w-full accent-neutral-900" />
                  <span className="mt-0.5 block text-[11px] text-neutral-400">Desce título, cards e botão.</span>
                </Field>
              </Grid>
              <div className="mt-2">
                <Toggle label="🌑 Sombra no texto (legibilidade sobre imagem)" value={s.titleShadow ?? false} onChange={(v) => p({ titleShadow: v } as Partial<Step>)} />
              </div>
            </div>
          ) : null}


          <div className="rounded-xl bg-neutral-50 p-3">
            <span className="mb-1 block text-xs font-semibold text-neutral-500">Card do prêmio ganho (destaque)</span>
            <span className="mb-2 block text-[11px] text-neutral-400">
              Deixe o fundo vazio para usar a cor do próprio prêmio.
            </span>
            <Grid>
              {/* botão em linha própria: dividindo a célula com o seletor de cor
                  ele quebrava em 3 linhas e sobrepunha o campo ao lado */}
              <Field label="Fundo do card em destaque">
                <div className="space-y-1.5">
                  <ColorField value={s.destaqueBg ?? "#16a34a"} onChange={(v) => p({ destaqueBg: v } as Partial<Step>)} label="Fundo do destaque" />
                  <button type="button" onClick={() => p({ destaqueBg: "" } as Partial<Step>)}
                    className="w-full whitespace-nowrap rounded-md border border-neutral-300 px-2 py-1 text-[11px] font-semibold text-neutral-500 hover:bg-neutral-100">
                    usar cor do prêmio
                  </button>
                </div>
              </Field>
              <Field label="Texto do card em destaque">
                <ColorField value={s.destaqueText ?? "#ffffff"} onChange={(v) => p({ destaqueText: v } as Partial<Step>)} label="Texto do destaque" />
              </Field>
              <Field label={`Opacidade dos outros cards: ${s.perdedoresOpacidade ?? 45}%`} full>
                <input type="range" min={0} max={100} value={s.perdedoresOpacidade ?? 45}
                  onChange={(e) => p({ perdedoresOpacidade: Number(e.target.value) } as Partial<Step>)}
                  className="w-full accent-neutral-900" />
                <span className="mt-0.5 block text-[11px] text-neutral-400">Quanto menor, mais o prêmio ganho se destaca.</span>
              </Field>
              <Field label={`Escurecimento da tela ao revelar: ${s.escurecimento ?? 68}%`} full>
                <input type="range" min={0} max={100} value={s.escurecimento ?? 68}
                  onChange={(e) => p({ escurecimento: Number(e.target.value) } as Partial<Step>)}
                  className="w-full accent-neutral-900" />
                <span className="mt-0.5 block text-[11px] text-neutral-400">Efeito holofote: só o prêmio e o botão de redirect ficam iluminados. 0% desliga.</span>
              </Field>
            </Grid>
          </div>

          <Grid>
            <Field label="Link do botão (WhatsApp)" full>
              <Text value={s.ctaUrl} onChange={(v) => p({ ctaUrl: v } as Partial<Step>)} />
            </Field>
            <Field label="Texto do botão final" full><Text value={s.winCta} onChange={(v) => p({ winCta: v } as Partial<Step>)} /></Field>
          </Grid>

          <div className="space-y-2 rounded-xl bg-neutral-50 p-3">
            <Toggle label="🔊 Som na revelação" value={sound.enabled} onChange={(v) => p({ sound: { ...sound, enabled: v } } as Partial<Step>)} />
            {sound.enabled ? (
              <div className="space-y-1">
                <span className="block text-[11px] font-semibold text-neutral-500">Som: cole a URL de um .mp3 (vazio = som padrão)</span>
                <div className="flex items-center gap-2">
                  <input className="w-full rounded-lg border border-neutral-300 px-3 py-1.5 text-sm"
                    value={sound.winUrl ?? ""} onChange={(e) => p({ sound: { ...sound, winUrl: e.target.value || undefined } } as Partial<Step>)}
                    placeholder="https://.../premiacao.mp3" />
                  {/* Sem URL o botão ficava DESABILITADO, contradizendo o rótulo
                      "vazio = som padrão" — não dava pra ouvir o padrão. Agora
                      toca o `playWin()` sintetizado e solta o confete junto,
                      que é exatamente o que a lead recebe ao revelar. */}
                  <button type="button" title="Ouvir como fica na revelação"
                    onClick={() => {
                      if (sound.winUrl) { try { new Audio(sound.winUrl).play(); } catch { /* url inválida */ } }
                      else playWin();
                      if (s.confete ?? true) {
                        import("canvas-confetti")
                          .then((m) => m.default({ particleCount: 140, spread: 80, origin: { y: 0.4 } }))
                          .catch(() => { /* pacote ausente: fica só o som */ });
                      }
                    }}
                    className="shrink-0 rounded-md bg-neutral-900 px-2.5 py-1.5 text-xs font-semibold text-white">▶ Testar</button>
                </div>
              </div>
            ) : null}
            <Toggle label="🎉 Confete ao revelar" value={s.confete ?? true} onChange={(v) => p({ confete: v } as Partial<Step>)} />
            <Toggle label="🔒 Permitir apenas 1 raspagem por dispositivo" value={s.oncePerDevice ?? false} onChange={(v) => p({ oncePerDevice: v } as Partial<Step>)} />
          </div>
        </div>
      );
    }
    case "measure": {
      const s = step as MeasureStep;
      return (
        <Grid>
          {/* `title`/`subtitle` são os nomes novos; se a lâmina veio do formato
              antigo (question/help), grava nos dois pra não perder o texto. */}
          <Field label="Pergunta" full><HtmlField value={s.title ?? s.question} onChange={(v) => p({ title: v, question: v } as Partial<Step>)} /></Field>
          <Field label="Ajuda/subtítulo" full><HtmlField value={s.subtitle ?? s.help} onChange={(v) => p({ subtitle: v, help: v } as Partial<Step>)} /></Field>
          <Field label="Mínimo da régua"><Num value={s.min ?? 0} onChange={(v) => p({ min: v } as Partial<Step>)} /></Field>
          <Field label="Máximo da régua"><Num value={s.max ?? 100} onChange={(v) => p({ max: v } as Partial<Step>)} /></Field>
          <Field label="Passo (de quanto em quanto)"><Num value={s.step ?? 1} onChange={(v) => p({ step: v || 1 } as Partial<Step>)} /></Field>
          <Field label="Começa em"><Num value={s.value ?? s.defaultValue ?? 0} onChange={(v) => p({ value: v, defaultValue: v } as Partial<Step>)} /></Field>
          <Field label="Marca numerada a cada N"><Num value={s.majorEvery ?? 5} onChange={(v) => p({ majorEvery: Math.max(1, v) } as Partial<Step>)} /></Field>
          <Field label="Sufixo (se sem unidades)"><Text value={s.suffix} onChange={(v) => p({ suffix: v } as Partial<Step>)} /></Field>
          <Field label="Unidades (toggle)"><StringList items={s.units ?? []} onChange={(v) => p({ units: v } as Partial<Step>)} addLabel="Unidade" placeholder="KG" /></Field>
          <Field label="Botão"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></Field>
          <Toggle label="Vibrar a cada marca (celular)" value={s.haptic !== false} onChange={(v) => p({ haptic: v } as Partial<Step>)} />
        </Grid>
      );
    }
    case "slider": {
      const s = step as SliderStep;
      return (
        <Grid>
          <Field label="Pergunta" full><HtmlField value={s.question} onChange={(v) => p({ question: v } as Partial<Step>)} /></Field>
          <Field label="Ajuda/subtítulo" full><HtmlField value={s.help} onChange={(v) => p({ help: v } as Partial<Step>)} /></Field>
          <Field label="Mínimo"><Num value={s.min ?? 0} onChange={(v) => p({ min: v } as Partial<Step>)} /></Field>
          <Field label="Máximo"><Num value={s.max ?? 10} onChange={(v) => p({ max: v } as Partial<Step>)} /></Field>
          <Field label="Passo"><Num value={s.step ?? 1} onChange={(v) => p({ step: v } as Partial<Step>)} /></Field>
          <Field label="Valor padrão"><Num value={s.defaultValue ?? 5} onChange={(v) => p({ defaultValue: v } as Partial<Step>)} /></Field>
          <Field label="Sufixo"><Text value={s.suffix} onChange={(v) => p({ suffix: v } as Partial<Step>)} /></Field>
          <Field label="Imagem (opcional)"><ImageField value={s.image} onChange={(v) => p({ image: v } as Partial<Step>)} /></Field>
          <div className="flex items-end"><Toggle label="Mostrar escala" value={s.showScale} onChange={(v) => p({ showScale: v } as Partial<Step>)} /></div>
          <Field label="Botão"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></Field>
        </Grid>
      );
    }
    case "hero": {
      const s = step as HeroStep;
      return (
        <div className="space-y-3">
          <Grid>
            <Field label="Selo (badge)"><Text value={s.badge} onChange={(v) => p({ badge: v } as Partial<Step>)} /></Field>
            <Field label="Imagem"><ImageField value={s.image} onChange={(v) => p({ image: v } as Partial<Step>)} /></Field>
            <Field label="Título" full><HtmlField value={s.title} onChange={(v) => p({ title: v } as Partial<Step>)} /></Field>
            <Field label="Subtítulo" full><HtmlField value={s.subtitle} onChange={(v) => p({ subtitle: v } as Partial<Step>)} /></Field>
            <Field label="Botão (CTA)"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></Field>
            <Field label="Prova social"><Text value={s.social} onChange={(v) => p({ social: v } as Partial<Step>)} /></Field>
            <Field label="Tempo"><Text value={s.time} onChange={(v) => p({ time: v } as Partial<Step>)} /></Field>
          </Grid>
          <Field label="Galeria (URLs)"><StringList items={s.gallery ?? []} onChange={(v) => p({ gallery: v } as Partial<Step>)} placeholder="https://..." addLabel="Imagem" /></Field>
          {s.gallery?.length ? (
            <Grid>
              <Field label="Tamanho das fotos (px)"><Num value={s.gallerySize ?? 96} onChange={(v) => p({ gallerySize: v } as Partial<Step>)} /></Field>
              <Field label="Velocidade do carrossel (seg/volta — menor = + rápido)"><Num value={s.gallerySpeed ?? 20} onChange={(v) => p({ gallerySpeed: v } as Partial<Step>)} /></Field>
            </Grid>
          ) : null}
        </div>
      );
    }
    case "name": {
      const s = step as NameStep;
      return (
        <Grid>
          <Field label="Emoji"><Text value={s.emoji} onChange={(v) => p({ emoji: v } as Partial<Step>)} /></Field>
          <Field label="Placeholder"><Text value={s.placeholder} onChange={(v) => p({ placeholder: v } as Partial<Step>)} /></Field>
          <Field label="Título" full><HtmlField value={s.title} onChange={(v) => p({ title: v } as Partial<Step>)} /></Field>
          <Field label="Subtítulo" full><HtmlField value={s.subtitle} onChange={(v) => p({ subtitle: v } as Partial<Step>)} /></Field>
          <Field label="Botão"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></Field>
        </Grid>
      );
    }
    case "confirm": {
      const s = step as ConfirmStep;
      const zonasGauge = s.gaugeZones ?? [];
      const temGauge = s.gaugeValue != null;
      const patchZonaGauge = (i: number, patch: Partial<{ label: string; color: string; upTo: number }>) =>
        p({ gaugeZones: zonasGauge.map((z, k) => (k === i ? { ...z, ...patch } : z)) } as Partial<Step>);
      return (
        <div className="space-y-3">
          <Grid>
            <Field label="Emoji"><Text value={s.emoji} onChange={(v) => p({ emoji: v } as Partial<Step>)} /></Field>
            <Field label="Selo"><Text value={s.seal} onChange={(v) => p({ seal: v } as Partial<Step>)} /></Field>
            <Field label="Título" full><HtmlField value={s.title} onChange={(v) => p({ title: v } as Partial<Step>)} /></Field>
            <Field label="Corpo (use {nome})" full><HtmlField value={s.body ?? s.subtitle} onChange={(v) => p({ body: v } as Partial<Step>)} rows={3} /></Field>
            <Field label="Botão"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></Field>
          </Grid>

          <div className="rounded-xl bg-neutral-50 p-3">
            <Toggle
              label="🎯 Mostrar medidor no topo"
              value={temGauge}
              onChange={(v) => p((v
                ? {
                    gaugeValue: 92, gaugeMax: 100, gaugeSuffix: "%",
                    gaugeZones: [
                      { label: "BAIXO", color: "#ef4444", upTo: 40 },
                      { label: "MÉDIO", color: "#f59e0b", upTo: 70 },
                      { label: "ALTO", color: "#16a34a", upTo: 100 },
                    ],
                  }
                : { gaugeValue: undefined }) as Partial<Step>)}
            />
            {temGauge ? (
              <div className="mt-2 space-y-2">
                <Grid>
                  <Field label="Valor do ponteiro"><Num value={s.gaugeValue ?? 92} onChange={(v) => p({ gaugeValue: v } as Partial<Step>)} /></Field>
                  <Field label="Escala máxima"><Num value={s.gaugeMax ?? 100} onChange={(v) => p({ gaugeMax: v || 100 } as Partial<Step>)} /></Field>
                  <Field label="Sufixo"><Text value={s.gaugeSuffix} onChange={(v) => p({ gaugeSuffix: v } as Partial<Step>)} /></Field>
                  <Field label="Rótulo fixo (vazio = nome da faixa)"><Text value={s.gaugeLabel} onChange={(v) => p({ gaugeLabel: v || undefined } as Partial<Step>)} /></Field>
                </Grid>
                <div>
                  <span className="mb-1 block text-xs font-semibold text-neutral-500">Faixas (esquerda → direita)</span>
                  <p className="mb-1.5 text-[11px] leading-snug text-neutral-400">
                    &quot;Até&quot; = valor onde a faixa termina. Todas em 0 divide o arco em partes iguais.
                  </p>
                  <div className="space-y-2">
                    {zonasGauge.map((z, i) => (
                      <div key={i} className="flex items-center gap-2 rounded-lg border border-neutral-200 p-2">
                        <ColorField value={z.color} onChange={(v) => patchZonaGauge(i, { color: v })} className="h-8 w-9" label="Cor da faixa" />
                        <input value={z.label} onChange={(e) => patchZonaGauge(i, { label: e.target.value })} placeholder="Rótulo" className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
                        <input type="number" value={z.upTo ?? 0} onChange={(e) => patchZonaGauge(i, { upTo: Number(e.target.value) })}
                          title="Até que valor esta faixa vai" className="w-[68px] shrink-0 rounded-lg border border-neutral-300 px-2 py-2 text-sm tabular-nums" />
                        <button type="button" onClick={() => p({ gaugeZones: zonasGauge.filter((_, k) => k !== i) } as Partial<Step>)}
                          disabled={zonasGauge.length <= 1} className="shrink-0 text-sm text-red-500 disabled:opacity-30">✕</button>
                      </div>
                    ))}
                    <button type="button" onClick={() => p({ gaugeZones: [...zonasGauge, { label: "Nova", color: "#43b97f" }] } as Partial<Step>)}
                      className="rounded-md bg-neutral-900 px-2 py-1 text-xs font-semibold text-white">+ Faixa</button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      );
    }
    case "question": {
      const s = step as QuestionStep;
      return (
        <div className="space-y-3">
          <Field label="Pergunta (use {nome})"><HtmlField value={s.question} onChange={(v) => p({ question: v } as Partial<Step>)} /></Field>
          <Field label="Ajuda/subtítulo"><HtmlField value={s.help} onChange={(v) => p({ help: v } as Partial<Step>)} /></Field>
          <Grid>
            <Field label="Layout das opções">
              <Select value={s.layout ?? "list"} onChange={(v) => p({ layout: v } as Partial<Step>)}
                options={[{ value: "list", label: "Lista" }, { value: "cards", label: "Cards com imagem" }]} />
            </Field>
            <div className="flex items-end"><Toggle label="Múltipla escolha" value={s.multi} onChange={(v) => p({ multi: v } as Partial<Step>)} /></div>
            <Field label="Resposta define a variável (override do IP)">
              <Select value={s.captures ?? ""} onChange={(v) => p({ captures: (v || undefined) as QuestionStep["captures"] } as Partial<Step>)}
                options={[{ value: "", label: "Não (pergunta normal)" }, { value: "estado", label: "{estado} — confirma o estado" }, { value: "cidade", label: "{cidade} — confirma a cidade" }]} />
            </Field>
          </Grid>
          <Field label="Opções"><OptionsList items={s.options} onChange={(v) => p({ options: v } as Partial<Step>)} /></Field>
          <Grid>
            <Field label="Micro-loading (opcional)"><Text value={s.loadingText} onChange={(v) => p({ loadingText: v } as Partial<Step>)} /></Field>
            <Field label="Botão (vazio = auto-avança)"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></Field>
            <Field label="Insight pós-resposta (opcional)" full><Area value={s.insight} onChange={(v) => p({ insight: v } as Partial<Step>)} /></Field>
          </Grid>
        </div>
      );
    }
    case "loading": {
      const s = step as LoadingStep;
      const diag = s.style === "diagnostico";
      // O diagnóstico reusa os mesmos campos do checklist (título, rótulos,
      // legenda) — só as micro-perguntas ficam de fora, porque ele não pausa.
      const checklist = s.style === "checklist" || diag;
      const cps = s.checkpoints ?? [];
      const patchCp = (i: number, patch: Partial<LoadingCheckpoint>) =>
        p({ checkpoints: cps.map((c, k) => (k === i ? { ...c, ...patch } : c)) } as Partial<Step>);
      return (
        <div className="space-y-3">
          <Grid>
            <Field label="Estilo">
              <Select value={s.style ?? "simple"} onChange={(v) => p({ style: v } as Partial<Step>)}
                options={[
                  { value: "simple", label: "Simples (pulso + frases)" },
                  { value: "checklist", label: "Sofisticado (barras + micro-perguntas)" },
                  { value: "diagnostico", label: "Diagnóstico (anel + caixas com ícone)" },
                ]} />
            </Field>
            <Field label="Variante">
              <Select value={s.variant ?? "light"} onChange={(v) => p({ variant: v } as Partial<Step>)}
                options={[{ value: "light", label: "Claro" }, { value: "dark", label: "Escuro" }]} />
            </Field>
            <Field label={checklist ? "Duração total (ms)" : "Duração por slide (ms)"}><Num value={s.durationMs ?? (checklist ? 4200 : 1700)} onChange={(v) => p({ durationMs: v } as Partial<Step>)} /></Field>
            <Field label="Logo"><ImageField value={s.logo} onChange={(v) => p({ logo: v } as Partial<Step>)} /></Field>
          </Grid>
          {checklist ? (
            <>
              <Field label="Título do topo"><HtmlField value={s.title} onChange={(v) => p({ title: v } as Partial<Step>)} /></Field>
              <Field label={diag ? "Caixas (uma verificação por linha)" : "Barras (rótulos sequenciais)"}>
                <StringList items={s.bars ?? []} onChange={(v) => p({ bars: v } as Partial<Step>)} addLabel={diag ? "Caixa" : "Barra"} placeholder="Analisando suas respostas" />
              </Field>
              {diag ? (
                <Field label="Ícones das caixas (emoji, mesma ordem)">
                  <StringList items={s.icons ?? []} onChange={(v) => p({ icons: v } as Partial<Step>)} addLabel="Ícone" placeholder="🔍" />
                </Field>
              ) : null}
              <Field label={diag ? "Subtítulo (use {nome})" : "Legenda (use {nome})"}><StringList items={s.slides} onChange={(v) => p({ slides: v } as Partial<Step>)} addLabel="Linha" /></Field>
              {/* micro-perguntas não existem no diagnóstico: ele não pausa */}
              {!diag ? (
              <div>
                <span className="mb-1 block text-xs font-semibold text-neutral-500">Micro-perguntas (modal pausa o loading)</span>
                <div className="space-y-2">
                  {cps.map((c, i) => (
                    <div key={i} className="space-y-2 rounded-lg border border-neutral-200 p-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-neutral-500">em</span>
                        <input type="number" min={1} max={99} value={c.at} onChange={(e) => patchCp(i, { at: Number(e.target.value) })} className="w-16 rounded-md border border-neutral-300 px-2 py-1 text-sm" />
                        <span className="text-[11px] text-neutral-500">%</span>
                        <input value={c.question} onChange={(e) => patchCp(i, { question: e.target.value })} placeholder="Pergunta" className="w-full rounded-md border border-neutral-300 px-2 py-1 text-sm" />
                        <button type="button" onClick={() => p({ checkpoints: cps.filter((_, k) => k !== i) } as Partial<Step>)} className="shrink-0 text-sm text-red-500">✕</button>
                      </div>
                      <StringList items={c.options} onChange={(v) => patchCp(i, { options: v })} addLabel="Opção" placeholder="Opção" />
                    </div>
                  ))}
                  <button type="button" onClick={() => p({ checkpoints: [...cps, { at: 50, question: "Nova pergunta?", options: ["Sim", "Não"] }] } as Partial<Step>)} className="rounded-md bg-neutral-900 px-2 py-1 text-xs font-semibold text-white">+ Micro-pergunta</button>
                </div>
              </div>
              ) : null}
            </>
          ) : (
            <Field label="Slides (use {nome})"><StringList items={s.slides} onChange={(v) => p({ slides: v } as Partial<Step>)} addLabel="Slide" /></Field>
          )}
        </div>
      );
    }
    case "gauge": {
      const s = step as GaugeStep;
      const zones = s.zones ?? [];
      const patchZone = (i: number, patch: Partial<{ label: string; color: string; upTo: number }>) =>
        p({ zones: zones.map((z, k) => (k === i ? { ...z, ...patch } : z)) } as Partial<Step>);
      const modo = s.mode ?? (s.range ? "range" : "fixed");
      return (
        <div className="space-y-3">
          <Grid>
            <Field label="Título" full><HtmlField value={s.title} onChange={(v) => p({ title: v } as Partial<Step>)} /></Field>
            <Field label="Subtítulo" full><HtmlField value={s.subtitle} onChange={(v) => p({ subtitle: v } as Partial<Step>)} /></Field>
            <Field label="Ponteiro" full>
              <Select value={modo} onChange={(v) => p({ mode: v } as Partial<Step>)}
                options={[
                  { value: "fixed" as const, label: "Fixo — sempre no mesmo valor" },
                  { value: "range" as const, label: "Sorteado dentro de uma faixa" },
                ]} />
            </Field>
            {modo === "range" ? (
              <>
                <Field label="Ponteiro mín. (faixa)"><Num value={s.range?.[0] ?? 70} onChange={(v) => p({ range: [v, s.range?.[1] ?? 90] } as Partial<Step>)} /></Field>
                <Field label="Ponteiro máx. (faixa)"><Num value={s.range?.[1] ?? 90} onChange={(v) => p({ range: [s.range?.[0] ?? 70, v] } as Partial<Step>)} /></Field>
              </>
            ) : (
              <Field label="Valor do ponteiro" full><Num value={s.value ?? 82} onChange={(v) => p({ value: v } as Partial<Step>)} /></Field>
            )}
            <Field label="Escala mín."><Num value={s.scaleMin ?? 0} onChange={(v) => p({ scaleMin: v } as Partial<Step>)} /></Field>
            <Field label="Escala máx."><Num value={s.scaleMax ?? 100} onChange={(v) => p({ scaleMax: v } as Partial<Step>)} /></Field>
            <Field label="Marcas numeradas (0 = nenhuma)"><Num value={s.ticks ?? 5} onChange={(v) => p({ ticks: Math.max(0, v) } as Partial<Step>)} /></Field>
            <Toggle label="Mostrar o número grande" value={s.showValue !== false} onChange={(v) => p({ showValue: v } as Partial<Step>)} />
            <Field label="Sufixo"><Text value={s.suffix} onChange={(v) => p({ suffix: v } as Partial<Step>)} /></Field>
            <Field label="Veredito (use {valor})"><Text value={s.verdict} onChange={(v) => p({ verdict: v } as Partial<Step>)} /></Field>
          </Grid>
          <div>
            <span className="mb-1 block text-xs font-semibold text-neutral-500">Zonas (esquerda → direita)</span>
            <p className="mb-1.5 text-[11px] leading-snug text-neutral-400">
              &quot;Até&quot; = valor da escala onde a zona termina. Deixe todas em 0 para dividir o arco em fatias iguais.
            </p>
            <div className="space-y-2">
              {zones.map((z, i) => (
                <div key={i} className="flex items-center gap-2 rounded-lg border border-neutral-200 p-2">
                  <ColorField value={z.color} onChange={(v) => patchZone(i, { color: v })} className="h-8 w-9" label="Cor da faixa" />
                  <input value={z.label} onChange={(e) => patchZone(i, { label: e.target.value })} placeholder="Rótulo" className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
                  <input type="number" value={z.upTo ?? 0} onChange={(e) => patchZone(i, { upTo: Number(e.target.value) })}
                    title="Até que valor da escala esta zona vai" className="w-[68px] shrink-0 rounded-lg border border-neutral-300 px-2 py-2 text-sm tabular-nums" />
                  <button type="button" onClick={() => p({ zones: zones.filter((_, k) => k !== i) } as Partial<Step>)} disabled={zones.length <= 1} className="shrink-0 text-sm text-red-500 disabled:opacity-30">✕</button>
                </div>
              ))}
              <button type="button" onClick={() => p({ zones: [...zones, { label: "Nova", color: "#43b97f" }] } as Partial<Step>)} className="rounded-md bg-neutral-900 px-2 py-1 text-xs font-semibold text-white">+ Zona</button>
            </div>
          </div>
          <Field label="Legenda (use {valor}/{nome})"><HtmlField value={s.caption} onChange={(v) => p({ caption: v } as Partial<Step>)} /></Field>
          <Field label="Botão"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></Field>
        </div>
      );
    }
    case "result": {
      const s = step as ResultStep;
      return (
        <Grid>
          <Field label="% mínimo (faixa)"><Num value={s.range[0]} onChange={(v) => p({ range: [v, s.range[1]] } as Partial<Step>)} /></Field>
          <Field label="% máximo (faixa)"><Num value={s.range[1]} onChange={(v) => p({ range: [s.range[0], v] } as Partial<Step>)} /></Field>
          <Field label="'Mínimo necessário' exibido"><Num value={s.minShown ?? 0} onChange={(v) => p({ minShown: v } as Partial<Step>)} /></Field>
          <Field label="Botão"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></Field>
          <Field label="Rótulo do anel"><Text value={s.ringLabel} onChange={(v) => p({ ringLabel: v } as Partial<Step>)} placeholder="Compatível" /></Field>
          <Field label="Título (use {nome})" full><HtmlField value={s.title} onChange={(v) => p({ title: v } as Partial<Step>)} /></Field>
          <Field label="Subtítulo" full><HtmlField value={s.subtitle} onChange={(v) => p({ subtitle: v } as Partial<Step>)} /></Field>
          <Field label="Corpo" full><HtmlField value={s.body} onChange={(v) => p({ body: v } as Partial<Step>)} rows={3} /></Field>
          <Field label="Card verde — título"><Text value={s.approvedTitle} onChange={(v) => p({ approvedTitle: v } as Partial<Step>)} placeholder="Você foi aprovada!" /></Field>
          <Field label="Card verde — texto" full><HtmlField value={s.approvedBody} onChange={(v) => p({ approvedBody: v } as Partial<Step>)} /></Field>
        </Grid>
      );
    }
    case "offer": {
      const s = step as OfferStep;
      const stats = s.stats ?? [];
      const patchStat = (i: number, patch: Partial<{ value: string; label: string }>) =>
        p({ stats: stats.map((x, k) => (k === i ? { ...x, ...patch } : x)) } as Partial<Step>);
      return (
        <div className="space-y-4">
          <Grid>
            <Field label="Selo"><Text value={s.badge} onChange={(v) => p({ badge: v } as Partial<Step>)} /></Field>
            <Field label="Imagem (foto redonda)"><ImageField value={s.image} onChange={(v) => p({ image: v } as Partial<Step>)} /></Field>
            <div className="flex items-end"><Toggle label="Selo verificado (azul) na foto" value={s.verified} onChange={(v) => p({ verified: v } as Partial<Step>)} /></div>
            <Field label="Título" full><HtmlField value={s.title} onChange={(v) => p({ title: v } as Partial<Step>)} /></Field>
            <Field label="Corpo (apresentação)" full><HtmlField value={s.body} onChange={(v) => p({ body: v } as Partial<Step>)} rows={5} /></Field>
          </Grid>
          <div>
            <span className="mb-1 block text-xs font-semibold text-neutral-500">Caixas de prova social (ex: 5+ anos)</span>
            <div className="space-y-2">
              {stats.map((st, i) => (
                <div key={i} className="flex items-center gap-2 rounded-lg border border-neutral-200 p-2">
                  <input className="w-24 rounded-lg border border-neutral-300 px-2 py-1.5 text-sm font-bold" value={st.value} onChange={(e) => patchStat(i, { value: e.target.value })} placeholder="5+" />
                  <input className="w-full rounded-lg border border-neutral-300 px-2 py-1.5 text-sm" value={st.label} onChange={(e) => patchStat(i, { label: e.target.value })} placeholder="anos" />
                  <button type="button" onClick={() => p({ stats: stats.filter((_, k) => k !== i) } as Partial<Step>)} className="shrink-0 text-sm text-red-500">✕</button>
                </div>
              ))}
              <button type="button" onClick={() => p({ stats: [...stats, { value: "", label: "" }] } as Partial<Step>)} className="rounded-md bg-neutral-900 px-2 py-1 text-xs font-semibold text-white">+ Caixa</button>
            </div>
          </div>
          <div className="rounded-xl bg-[#3a241a]/5 p-3">
            <Field label="Card escuro do presente — título"><Text value={s.giftTitle} onChange={(v) => p({ giftTitle: v } as Partial<Step>)} placeholder="🎁 Presente de boas-vindas" /></Field>
            <div className="mt-3"><Field label="Card do presente — texto"><HtmlField value={s.giftBody} onChange={(v) => p({ giftBody: v } as Partial<Step>)} rows={3} /></Field></div>
          </div>
          <Field label="Botão"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></Field>
        </div>
      );
    }
    case "capture": {
      const s = step as CaptureStep;
      return (
        <Grid>
          <Field label="Título" full><HtmlField value={s.title} onChange={(v) => p({ title: v } as Partial<Step>)} /></Field>
          <Field label="Corpo" full><HtmlField value={s.body} onChange={(v) => p({ body: v } as Partial<Step>)} rows={3} /></Field>
          <Field label="Imagem (ebook)"><ImageField value={s.image} onChange={(v) => p({ image: v } as Partial<Step>)} /></Field>
          <Field label="Selo na imagem (ex: GRÁTIS)"><Text value={s.freeBadge} onChange={(v) => p({ freeBadge: v } as Partial<Step>)} placeholder="GRÁTIS" /></Field>
          <Field label="Nota verde (WhatsApp) acima do form" full><HtmlField value={s.note} onChange={(v) => p({ note: v } as Partial<Step>)} rows={2} /></Field>
          <Field label="Linha de segurança (abaixo do botão)" full><Text value={s.secure} onChange={(v) => p({ secure: v } as Partial<Step>)} placeholder="🔒 Seus dados estão protegidos..." /></Field>
          <Field label="Label do nome"><Text value={s.nameLabel} onChange={(v) => p({ nameLabel: v } as Partial<Step>)} /></Field>
          <Field label="Placeholder do nome"><Text value={s.namePlaceholder} onChange={(v) => p({ namePlaceholder: v } as Partial<Step>)} /></Field>
          <Field label="Label do telefone"><Text value={s.phoneLabel} onChange={(v) => p({ phoneLabel: v } as Partial<Step>)} /></Field>
          <Field label="Placeholder do telefone"><Text value={s.phonePlaceholder} onChange={(v) => p({ phonePlaceholder: v } as Partial<Step>)} /></Field>
          <Field label="Máscara do telefone (9 = dígito)">
            <Select value={s.phoneMask ?? ""} onChange={(v) => p({ phoneMask: v || undefined } as Partial<Step>)}
              options={[
                { value: "", label: "Sem máscara" },
                { value: "(99) 99999-9999", label: "(99) 99999-9999 — Brasil" },
                { value: "+55 (99) 99999-9999", label: "+55 (99) 99999-9999 — Brasil c/ país" },
                { value: "+1 (999) 999-9999", label: "+1 (999) 999-9999 — EUA" },
                { value: "+999 999 999 999", label: "+999 999 999 999 — Europa" },
              ]} />
          </Field>
          <Field label="Máscara personalizada (sobrescreve)"><Text value={s.phoneMask} onChange={(v) => p({ phoneMask: v || undefined } as Partial<Step>)} placeholder="(99) 99999-9999" /></Field>
          <Field label="id/name do telefone"><Text value={s.phoneId} onChange={(v) => p({ phoneId: v } as Partial<Step>)} placeholder="telefone" /></Field>
          <Field label="id/name do nome"><Text value={s.nameId} onChange={(v) => p({ nameId: v } as Partial<Step>)} placeholder="nome" /></Field>
          <Field label="Botão"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></Field>
          <Field label="component_id (webhook)"><Text value={s.componentId} onChange={(v) => p({ componentId: v } as Partial<Step>)} /></Field>
        </Grid>
      );
    }
    case "post_capture": {
      const s = step as PostStep;
      return (
        <Grid>
          <Field label="Título (use {nome})" full><HtmlField value={s.title} onChange={(v) => p({ title: v } as Partial<Step>)} /></Field>
          <Field label="Corpo" full><HtmlField value={s.body} onChange={(v) => p({ body: v } as Partial<Step>)} rows={3} /></Field>
          <Field label="Card de aviso amarelo (🚨)" full><HtmlField value={s.warn} onChange={(v) => p({ warn: v } as Partial<Step>)} rows={2} /></Field>
          <Field label="Card secundário (Ahhh, quase ia esquecendo…)" full><HtmlField value={s.note} onChange={(v) => p({ note: v } as Partial<Step>)} rows={3} /></Field>
          <Field label="Botão"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></Field>
        </Grid>
      );
    }
    case "bridge": {
      const s = step as BridgeStep;
      return (
        <Grid>
          <Field label="Título" full><HtmlField value={s.title} onChange={(v) => p({ title: v } as Partial<Step>)} /></Field>
          <Field label="Corpo" full><HtmlField value={s.body} onChange={(v) => p({ body: v } as Partial<Step>)} rows={3} /></Field>
          <Field label="Aviso (vermelho)" full><Text value={s.warn} onChange={(v) => p({ warn: v } as Partial<Step>)} /></Field>
          <Field label="Botão"><Text value={s.cta} onChange={(v) => p({ cta: v } as Partial<Step>)} /></Field>
        </Grid>
      );
    }
    case "vsl": {
      const s = step as VslStep;
      const bar = s.headerBar ?? { enabled: false, text: "" };
      const patchBar = (patch: Partial<ScarcityBar>) => p({ headerBar: { ...bar, ...patch } } as Partial<Step>);
      return (
        <div className="space-y-4">
          <Field label="Embed do player (cole o <script>+<iframe> do VTurb/converteai)" full>
            <Area value={s.embedHtml} onChange={(v) => p({ embedHtml: v } as Partial<Step>)} rows={5} />
          </Field>
          <p className="-mt-2 text-[11px] text-neutral-400">Cole o código completo que o VTurb gera (botão &quot;Embed&quot;). Se preencher, ele substitui o Player ID antigo.</p>
          <Grid>
            <Field label="Título (acima do vídeo)" full><HtmlField value={s.title} onChange={(v) => p({ title: v } as Partial<Step>)} /></Field>
            <Field label="Link do checkout" full><Text value={s.checkoutUrl} onChange={(v) => p({ checkoutUrl: v } as Partial<Step>)} /></Field>
            <Field label="Texto do botão"><Text value={s.ctaText} onChange={(v) => p({ ctaText: v } as Partial<Step>)} /></Field>
            <Field label="Liberar CTA após (seg)"><Num value={s.pitchRevealAt ?? 0} onChange={(v) => p({ pitchRevealAt: v } as Partial<Step>)} /></Field>
          </Grid>
          <Field label="Fundo da lâmina (full-screen)"><BgField value={s.background} onChange={(v) => p({ background: v } as Partial<Step>)} /></Field>
          <div className="rounded-xl bg-neutral-50 p-3">
            <Toggle label="📢 Barra de escassez/cabeçalho" value={bar.enabled} onChange={(v) => patchBar({ enabled: v })} />
            {bar.enabled ? (
              <div className="mt-3 space-y-3">
                <Field label="Texto da barra"><Text value={bar.text} onChange={(v) => patchBar({ text: v })} placeholder="⚠️ ATENÇÃO: ESTE VÍDEO SAI DO AR EM BREVE" /></Field>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Cor de fundo">
                    <ColorField value={bar.bg || "#b86b00"} onChange={(v) => patchBar({ bg: v })} label="Cor de fundo" />
                  </Field>
                  <Field label="Cor do texto">
                    <ColorField value={bar.color || "#ffffff"} onChange={(v) => patchBar({ color: v })} label="Cor do texto" />
                  </Field>
                  <Field label="Revelar após (seg)"><Num value={bar.revealAt ?? 0} onChange={(v) => patchBar({ revealAt: v })} /></Field>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      );
    }
  }
  return null;
  })();

  return <EditorShell step={step} onChange={onChange} fields={fields} />;
}

/** Casca do editor com abas Conteúdo | Aparência (estrutura UX do inlead). */
function EditorShell({ step, onChange, fields }: { step: Step; onChange: (patch: Partial<Step>) => void; fields: React.ReactNode }) {
  const [tab, setTab] = useState<"conteudo" | "aparencia">("conteudo");
  const tabs: { key: "conteudo" | "aparencia"; label: string }[] = [
    { key: "conteudo", label: "Conteúdo" },
    { key: "aparencia", label: "Aparência" },
  ];
  return (
    <div>
      <div className="mb-4 flex gap-1 border-b border-neutral-200">
        {tabs.map((t) => (
          <button key={t.key} type="button" onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold transition ${tab === t.key ? "border-neutral-900 text-neutral-900" : "border-transparent text-neutral-400 hover:text-neutral-700"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "conteudo" ? fields : <AppearanceFields step={step} onChange={onChange} />}
    </div>
  );
}

/** Aparência do título da lâmina (alinhamento/tamanho/peso/cor) — WYSIWYG fase 2. */
function AppearanceFields({ step, onChange }: { step: Step; onChange: (patch: Partial<Step>) => void }) {
  const a = step.appearance ?? {};
  const set = (patch: Partial<StepAppearance>) => onChange({ appearance: { ...a, ...patch } } as Partial<Step>);
  const ALIGNS: { v: NonNullable<StepAppearance["align"]>; ic: string }[] = [
    { v: "left", ic: "⟝" }, { v: "center", ic: "≡" }, { v: "right", ic: "⟞" },
  ];
  return (
    <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
      <p className="mb-3 text-xs font-bold text-neutral-600">🎨 Título da lâmina</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <span className="mb-1 block text-xs font-semibold text-neutral-500">Alinhamento</span>
          <div className="inline-flex overflow-hidden rounded-lg border border-neutral-300">
            {ALIGNS.map((al) => (
              <button key={al.v} type="button" onClick={() => set({ align: al.v })}
                className={`px-3 py-1.5 text-sm ${(a.align ?? "left") === al.v ? "bg-neutral-900 text-white" : "bg-white text-neutral-600 hover:bg-neutral-100"}`}>{al.ic}</button>
            ))}
          </div>
        </div>
        <div>
          <span className="mb-1 block text-xs font-semibold text-neutral-500">Cor do título</span>
          <div className="flex items-center gap-2">
            <ColorField value={a.titleColor ?? "#171717"} onChange={(v) => set({ titleColor: v })} className="h-9 w-12" label="Cor do título" />
            {a.titleColor ? <button type="button" onClick={() => set({ titleColor: undefined })} className="text-xs text-red-500">limpar</button> : <span className="text-[11px] text-neutral-400">padrão do tema</span>}
          </div>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-neutral-500">Tamanho do título: <b>{a.titleSize ?? 26}px</b></span>
          <input type="range" min={16} max={56} value={a.titleSize ?? 26} onChange={(e) => set({ titleSize: Number(e.target.value) })} className="w-full accent-neutral-900" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-neutral-500">Peso do título</span>
          <WorkspaceSelect label="Peso do título" value={String(a.titleWeight ?? 700)} onChange={value=>set({titleWeight:Number(value)})} options={[400,500,600,700,800,900].map(value=>({value:String(value),label:String(value)}))}/>
        </label>
      </div>
    </div>
  );
}
