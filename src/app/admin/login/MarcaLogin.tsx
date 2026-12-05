"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./MarcaLogin.module.css";

const ns = 'http://www.w3.org/2000/svg';
const formas = {
  space: 'M47 9Q31 9 22 29L32 40Q53 28 47 9ZM22 25L12 41 23 37M36 38L22 52 24 41M35 23a4 4 0 1 0 8 0a4 4 0 1 0-8 0M23 42l-9 10m5-5L8 58m16-12-7 8',
  funil: 'M9 13H55L37 35V51L27 54V35Z',
  analytics: 'M11 11V53H55M16 42l11-13 8 7 17-20',
  perfil: 'M32 10a9 9 0 1 0 0 18a9 9 0 1 0 0-18M13 52c0-22 38-22 38 0',
  class: 'M19 11L55 32 19 53Z',
  meet: 'M17 50 9 56 11 44A22 18 0 1 1 17 50ZM17 32v3m7-10v12m8-17v22m8-17v12m7-6v3',
  guard: 'M32 8Q20 15 12 15v15q0 16 20 26 20-10 20-26V15Q44 15 32 8ZM24 29a10 10 0 1 1 1 12m-2-20 1 8 8-1',
  designer: 'M11 25h42v27H11ZM11 25 8 15 49 6 52 16ZM11 34h42m-31-22-3 11m18-15-3 11',
  spy: 'M43 26a17 17 0 1 0-34 0a17 17 0 1 0 34 0m-4 12 16 16M16 31l8-9 6 4 7-8',
};
const nomes = Object.keys(formas) as (keyof typeof formas)[];
const totalTracos = 58;
const ciclo = 3600;
const suavizar = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

export function MarcaLogin() {
  const desenho = useRef<SVGGElement>(null);
  const [nome, setNome] = useState<keyof typeof formas>('space');

  useEffect(() => {
    const grupo = desenho.current;
    if (!grupo) return;
    const simbolo: SVGGElement = grupo;
    const movimento = window.matchMedia('(prefers-reduced-motion: reduce)');
    const destinos = nomes.map(nome => {
      const caminho = document.createElementNS(ns, 'path');
      caminho.setAttribute('d', formas[nome]);
      const comprimento = caminho.getTotalLength();
      return Array.from({length: totalTracos}, (_, i) => {
        const distancia = comprimento * (i + .5) / totalTracos;
        const ponto = caminho.getPointAtLength(distancia);
        const seguinte = caminho.getPointAtLength(Math.min(comprimento, distancia + .25));
        return {
          x: ponto.x, y: ponto.y,
          angulo: Math.atan2(seguinte.y - ponto.y, seguinte.x - ponto.x) + Math.PI / 2,
        };
      }).sort((a, b) => Math.atan2(a.y - 32, a.x - 32) - Math.atan2(b.y - 32, b.x - 32));
    });
    const tracos = Array.from({length: totalTracos}, () => document.createElementNS(ns, 'line'));
    let tempoMarca = 0;
    let ultimoTempo: number | undefined;
    let ultimoNome = 0;
    let quadroMarca = 0;
    function desenharMarca(agora: number) {
      tempoMarca += ultimoTempo === undefined ? 0 : agora - ultimoTempo;
      ultimoTempo = agora;
      const indice = Math.floor(tempoMarca / ciclo) % nomes.length;
      const local = tempoMarca % ciclo;
      if (indice !== ultimoNome) {
        ultimoNome = indice;
        setNome(nomes[indice]);
      }
      const entrada = tempoMarca < ciclo ? 1 : suavizar(local / 850);
      const forma = entrada * suavizar((ciclo - local) / 650);
      const fase = tempoMarca / 250;
      destinos[indice].forEach((ponto, i) => {
        const a = i / totalTracos * Math.PI * 2 - Math.PI;
        const onda = Math.sin(a * 4 - fase);
        const raio = 21 + Math.sin(a * 3 + fase) * 1.1;
        const ajuste = Math.atan2(Math.sin(2 * (ponto.angulo - a)), Math.cos(2 * (ponto.angulo - a))) / 2;
        const angulo = a + ajuste * forma + onda * .22;
        const cos = Math.cos(angulo);
        const sen = Math.sin(angulo);
        const x = (32 + raio * Math.cos(a)) * (1 - forma) + ponto.x * forma + onda * .48 * cos;
        const y = (32 + raio * Math.sin(a)) * (1 - forma) + ponto.y * forma + onda * .48 * sen;
        const metade = .56 + onda * .16;
        const traco = tracos[i];
        traco.setAttribute('x1', String(x - cos * metade));
        traco.setAttribute('y1', String(y - sen * metade));
        traco.setAttribute('x2', String(x + cos * metade));
        traco.setAttribute('y2', String(y + sen * metade));
        traco.setAttribute('opacity', String(.75 + onda * .22));
      });
      quadroMarca = requestAnimationFrame(desenharMarca);
    }

    function sincronizarMarca() {
      cancelAnimationFrame(quadroMarca);
      ultimoTempo = undefined;
      if (movimento.matches) {
        tempoMarca = 0;
        ultimoNome = 0;
        setNome('space');
        const foguete = document.createElementNS(ns, 'path');
        foguete.setAttribute('d', formas.space);
        foguete.setAttribute('stroke-dasharray', '.9 2.9');
        simbolo.replaceChildren(foguete);
      } else if (!document.hidden) {
        simbolo.replaceChildren(...tracos);
        quadroMarca = requestAnimationFrame(desenharMarca);
      }
    }
    movimento.addEventListener('change', sincronizarMarca);
    document.addEventListener('visibilitychange', sincronizarMarca);
    sincronizarMarca();

    return () => {
      cancelAnimationFrame(quadroMarca);
      movimento.removeEventListener('change', sincronizarMarca);
      document.removeEventListener('visibilitychange', sincronizarMarca);
    };

  }, []);

  return (
    <>
      <svg className={styles.simbolo} viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
        <g ref={desenho}><path d={formas.space} strokeDasharray=".9 2.9" /></g>
      </svg>
      <h1 id="login-title" aria-label="CTFunil">
        <span aria-hidden="true">
          <strong>ct</strong><span key={nome} className={nome === 'space' ? undefined : styles.revelando}>{nome}</span>
        </span>
      </h1>
    </>
  );
}
