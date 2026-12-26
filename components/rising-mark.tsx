'use client';

import { useLayoutEffect, useState, type CSSProperties } from 'react';
import { VetraMark } from '@/components/vetra-mark';
import { headerShowsIn } from '@/lib/loading-exit';
import { SCREEN_ENTER_MS } from '@/lib/screen-transition';
import { cn } from '@/lib/utils';

/* Logo da barra do topo: a tela nasce com ela completa; as três barras descem
   até um toquinho e sobem de novo. Toca ao abrir o app, em qualquer tela, e
   toda vez que a home aparece. O início fica no
   módulo: a barra remonta em cada tela, e quem monta no meio continua de onde
   estava. CSS: `.vetra-rise*`. */

/** Cada barra no desenho de 448: recorte à esquerda e à direita, e altura. */
const BARS = [
  { left: 0, right: 292, height: 152 },
  { left: 156, right: 156, height: 240 },
  { left: 292, right: 0, height: 328 },
];
/** Do começo da primeira barra ao fim da última. */
const RISE_MS = 1180;
const STAGGER_MS = 80;
/** O que sobra de cada barra embaixo. */
const STUB = 76;
/** Na troca de tela, espera ela terminar de entrar. */
const AFTER_ENTER_MS = SCREEN_ENTER_MS + 80;
const percent = (value: number) => `${((value / 448) * 100).toFixed(3)}%`;

let startedAt: number | null = null;
const elapsed = () =>
  startedAt === null ? null : performance.now() - startedAt;

export function RisingMark({
  className,
  still = false,
}: {
  className?: string;
  still?: boolean;
}) {
  // null: esperando o app aparecer; número: ms já decorridos ao montar
  // (negativo: falta esse tanto, e o atraso do CSS espera sozinho).
  const [offset, setOffset] = useState(elapsed);

  // O Next guarda as telas escondidas: o efeito roda de novo quando a home
  // volta, e é isso que repete a animação.
  useLayoutEffect(() => {
    if (still) return;
    let timer = 0;
    const play = () => {
      const now = elapsed() ?? 0;
      setOffset(now);
      timer = window.setTimeout(() => setOffset(RISE_MS), RISE_MS - now);
    };
    const start = () => {
      const now = elapsed();
      if (now !== null && now < RISE_MS) return play();
      // Já tocou: só a home repete.
      if (now !== null && window.location.pathname !== '/')
        return setOffset(RISE_MS);
      // Espera o carregamento começar a sair, senão tocava escondida.
      const wait = headerShowsIn();
      if (wait === null) {
        timer = window.setTimeout(start, 40);
        return;
      }
      startedAt = performance.now() + (wait || AFTER_ENTER_MS);
      play();
    };
    timer = window.setTimeout(start, 0);
    return () => window.clearTimeout(timer);
  }, [still]);

  return (
    <span
      aria-hidden="true"
      className={cn(
        'vetra-rise relative inline-block shrink-0',
        !still && offset !== null && offset < RISE_MS && 'is-rising',
        className,
      )}
    >
      {BARS.map((bar, index) => (
        <span
          key={bar.height}
          className="absolute inset-0"
          style={{
            // O chão das barras corta o que desceu.
            clipPath: `inset(0 ${percent(bar.right)} ${percent(64)} ${percent(bar.left)})`,
          }}
        >
          <span
            className="vetra-rise-bar absolute inset-0"
            style={
              {
                '--rise-drop': percent(bar.height - STUB),
                '--rise-delay': `${Math.round(index * STAGGER_MS - (offset ?? 0))}ms`,
              } as CSSProperties
            }
          >
            <VetraMark className="size-full" />
          </span>
        </span>
      ))}
    </span>
  );
}
