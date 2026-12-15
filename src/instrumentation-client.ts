/**
 * Substitutos (polyfills) para celulares antigos. Roda antes do app hidratar.
 *
 * O Next 16 só atende, por padrão, Safari 16.4+ e Chrome 111+. As leads dos
 * funis chegam pelo WhatsApp com aparelhos antigos (iPhone parado no iOS 15,
 * Android sem atualizar), e nelas o JS quebrava: a página nasce com
 * `opacity:0` e só aparece quando o app hidrata, então ficava toda preta
 * (caso real em 15/12/2026, botão "Resgatar prêmio" do upbf1-v4).
 *
 * A sintaxe nova é convertida no build pelo `browserslist` do package.json;
 * aqui entram só as funções que o Next não cobre e que o código usa: `.at()`,
 * `findLast`, `replaceAll` e `structuredClone`. Cada uma só é instalada se
 * faltar no navegador.
 */

type ComAt<T> = { at(i: number): T | undefined };

function definir(alvo: object, nome: string, valor: unknown) {
  if (nome in alvo) return;
  try {
    Object.defineProperty(alvo, nome, { value: valor, writable: true, configurable: true });
  } catch { /* noop */ }
}

function at<T>(this: ArrayLike<T>, i: number): T | undefined {
  const n = Math.trunc(i) || 0;
  const k = n < 0 ? this.length + n : n;
  return k < 0 || k >= this.length ? undefined : this[k];
}
definir(Array.prototype, "at", at);
definir(String.prototype, "at", function (this: string, i: number) {
  return (at as (this: ArrayLike<string>, i: number) => string | undefined).call(String(this), i);
});
for (const Tipo of [Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array]) {
  definir(Tipo.prototype, "at", at as unknown as ComAt<number>["at"]);
}

definir(Array.prototype, "findLast", function <T>(this: T[], fn: (v: T, i: number, a: T[]) => unknown, ctx?: unknown) {
  for (let i = this.length - 1; i >= 0; i--) if (fn.call(ctx, this[i], i, this)) return this[i];
  return undefined;
});
definir(Array.prototype, "findLastIndex", function <T>(this: T[], fn: (v: T, i: number, a: T[]) => unknown, ctx?: unknown) {
  for (let i = this.length - 1; i >= 0; i--) if (fn.call(ctx, this[i], i, this)) return i;
  return -1;
});

definir(String.prototype, "replaceAll", function (this: string, busca: string | RegExp, troca: string | ((s: string, ...r: unknown[]) => string)) {
  if (busca instanceof RegExp) {
    if (!busca.global) throw new TypeError("replaceAll exige uma RegExp com a flag g");
    return String(this).replace(busca, troca as string);
  }
  const texto = String(this);
  const alvo = String(busca);
  if (!alvo) return texto.split("").join(typeof troca === "function" ? troca("") : troca);
  return texto.split(alvo).join(typeof troca === "function" ? troca(alvo) : String(troca).replace(/\$\$/g, "$"));
});

if (typeof globalThis.structuredClone !== "function") {
  // cópia profunda dos dados simples que os funis clonam (objetos de estado)
  definir(globalThis, "structuredClone", (v: unknown) => (v === undefined ? v : JSON.parse(JSON.stringify(v))));
}
