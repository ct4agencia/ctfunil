"use client";

import { useMemo, useRef, useState } from "react";

type Icon = [slug: string, asset: string, name: string, categories: number[], namePt?: string];
type Catalog = { version: string; categories: string[]; categoriesPt?: string[]; items: Icon[] };

const pageSize = 60;
let catalogPromise: Promise<Catalog> | undefined;
function loadCatalog() {
  return catalogPromise ??= fetch("/thiings/catalogo.json").then(response => {
    if (!response.ok) throw new Error("Catálogo indisponível");
    return response.json() as Promise<Catalog>;
  }).catch(error => {
    catalogPromise = undefined;
    throw error;
  });
}

const terms: Record<string, string[]> = {
  bolsa: ["bag", "purse"], mochila: ["backpack"],
  mulher: ["woman", "women", "female"], carteira: ["wallet", "purse"],
  costura: ["sewing", "needle", "thread"], croche: ["crochet"],
  relogio: ["clock", "watch"], tempo: ["time", "clock", "timer", "hourglass", "watch"],
  cronometro: ["stopwatch", "timer"], ampulheta: ["hourglass"],
  dinheiro: ["money", "cash", "coin"], estrela: ["star"], coracao: ["heart"],
  familia: ["family"], presente: ["gift"], costureira: ["seamstress"],
  tecido: ["fabric", "cloth"], artesanato: ["craft", "handmade"],
};
const normalize = (value: string) => value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const iconUrl = (asset: string) => `https://thiings-assets.com/i/${asset}/160.avif`;

export default function ThiingsPicker({ onPick }: { onPick: (url: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [catalog, setCatalog] = useState<Catalog>();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [error, setError] = useState(false);

  async function fetchCatalog() {
    setError(false);
    try { setCatalog(await loadCatalog()); }
    catch { setError(true); }
  }

  const matches = useMemo(() => {
    const words = normalize(query).trim().split(/\s+/).filter(Boolean);
    return (catalog?.items ?? []).filter(([slug, , name, categories, namePt]) => {
      if (!words.length) return true;
      const text = normalize([slug, name, namePt,
        ...categories.flatMap(i => [catalog?.categories[i], catalog?.categoriesPt?.[i]])].join(" "));
      return words.every(word => text.includes(word) || terms[word]?.some(term => text.includes(term)));
    });
  }, [catalog, query]);

  return <>
    <button type="button" className="rounded-md border border-neutral-300 px-2 py-1 text-xs font-semibold"
      onClick={() => { dialog.current?.showModal(); if (!catalog) void fetchCatalog(); }}>
      Escolher ícone Thiings
    </button>
    <dialog ref={dialog} aria-label="Catálogo de ícones Thiings"
      className="m-auto max-h-[85dvh] w-[min(94vw,44rem)] rounded-2xl border border-neutral-200 bg-white p-4 text-neutral-950 backdrop:bg-black/50">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Ícones Thiings</h2>
        <button type="button" className="rounded-md border px-2 py-1 text-sm" onClick={() => dialog.current?.close()}>Fechar</button>
      </div>
      <label className="block text-sm">Buscar ícones
        <input autoFocus type="search" value={query} placeholder="Ex.: bolsa, mulher, costura"
          className="mt-1 w-full rounded-lg border border-neutral-300 p-2"
          onChange={event => { setQuery(event.target.value); setPage(0); }} />
      </label>
      {error ? <button type="button" className="mt-3 underline" onClick={() => void fetchCatalog()}>Falha ao carregar. Tentar novamente</button> : null}
      {!catalog && !error ? <p className="mt-3 text-sm" role="status">Carregando catálogo…</p> : null}
      {catalog ? <>
        <p className="my-3 text-sm text-neutral-600" role="status">{matches.length.toLocaleString("pt-BR")} ícones</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {matches.slice(page * pageSize, (page + 1) * pageSize).map(([slug, asset, name, , namePt]) => (
            <button key={slug} type="button" title={namePt || name} className="grid justify-items-center gap-1 rounded-lg border p-1.5 text-xs hover:bg-neutral-100"
              onClick={() => { onPick(iconUrl(asset)); dialog.current?.close(); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={iconUrl(asset)} alt="" width="48" height="48" loading="lazy" decoding="async" />
              <span className="max-w-full truncate">{namePt || name}</span>
            </button>
          ))}
        </div>
        {matches.length > pageSize ? <div className="mt-4 flex items-center justify-between gap-2 text-sm">
          <button type="button" disabled={page === 0} className="rounded border px-2 py-1 disabled:opacity-40" onClick={() => setPage(value => value - 1)}>Anterior</button>
          <span>Página {page + 1} de {Math.ceil(matches.length / pageSize)}</span>
          <button type="button" disabled={(page + 1) * pageSize >= matches.length} className="rounded border px-2 py-1 disabled:opacity-40" onClick={() => setPage(value => value + 1)}>Próxima</button>
        </div> : null}
      </> : null}
    </dialog>
  </>;
}
