"use client";

import { useActionState, useState } from "react";
import { saveWaba } from "./waba-actions";

export type WabaRow = { instance_id: string; phone: string; name: string | null; created_at: string | null };
const inputClass = "min-h-10 w-full rounded-lg border border-ct-line bg-transparent px-3";

function WabaForm({ row, recent }: { row?: WabaRow; recent?: boolean }) {
  const [message, action, saving] = useActionState(saveWaba, "");
  return <form action={action} className="space-y-2 border-b border-ct-line pb-3">
    {recent && <span title="Cadastrada nos últimos 7 dias" className="inline-flex rounded-full bg-ct-blue px-2 py-1 text-xs font-semibold text-white">Nova</span>}
    <div className="grid gap-2 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end">
      <label>Instância do DataCrazy
        <input className={inputClass} name="instance_id" defaultValue={row?.instance_id} readOnly={!!row} required maxLength={128} />
      </label>
      <label>Nome
        <input className={inputClass} name="name" defaultValue={row?.name ?? ""} maxLength={120} />
      </label>
      <label>WhatsApp com DDI
        <input className={inputClass} name="phone" type="tel" defaultValue={row?.phone} required />
      </label>
      <button className="ct-btn-primary min-h-10 rounded-lg px-4" disabled={saving}>
        {saving ? "Salvando…" : row ? "Salvar" : "Cadastrar"}
      </button>
    </div>
    {message && <p role="status">{message}</p>}
  </form>;
}

export default function WabaSettings({ rows }: { rows: WabaRow[] | null }) {
  const [search, setSearch] = useState("");
  const [recentSince] = useState(() => Date.now() - 7 * 24 * 60 * 60 * 1000);
  if (!rows) return <p role="status">O cadastro de WABAs está indisponível neste ambiente.</p>;
  const query = search.trim().toLowerCase();
  const filtered = rows.filter(row => [row.instance_id, row.phone, row.name].some(value => value?.toLowerCase().includes(query)));
  return <section className="ct-panel max-w-[1100px] space-y-4 p-5">
    <h2 className="text-lg font-semibold">WABAs</h2>
    <WabaForm />
    <label className="block">Buscar instâncias cadastradas
      <input className={inputClass} value={search} onChange={event => setSearch(event.target.value)} />
    </label>
    {!filtered.length && <p>Nenhuma instância encontrada.</p>}
    {filtered.map(row => <WabaForm key={row.instance_id} row={row} recent={!!row.created_at && Date.parse(row.created_at) >= recentSince} />)}
  </section>;
}
