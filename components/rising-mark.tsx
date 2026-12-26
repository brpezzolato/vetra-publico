'use client';

import { useLayoutEffect, useState, type CSSProperties } from 'react';
import { VetraMark } from '@/components/vetra-mark';
import { headerShowsIn } from '@/lib/loading-exit';
import { cn } from '@/lib/utils';

/* Logo da barra do topo: as três barras sobem uma única vez, quando o app
   abre (ou a página recarrega). A barra remonta em cada tela, e o esqueleto
   dá lugar à tela no meio do caminho: por isso o início fica no módulo, e
   quem monta depois continua de onde estava.
   Começa junto com a chegada da barra do topo, e cada barra surge do
   transparente: parada antes de subir, parecia defeito.
   CSS: `.vetra-rise*`. */

/** Cada barra no desenho de 448: recorte à esquerda e à direita, e altura. */
const BARS = [
  { left: 0, right: 292, height: 152 },
  { left: 156, right: 156, height: 240 },
  { left: 292, right: 0, height: 328 },
];
/** Do começo da primeira barra ao fim da última. */
const RISE_MS = 840;
const STAGGER_MS = 90;
const percent = (value: number) => `${((value / 448) * 100).toFixed(3)}%`;

let startedAt: number | null = null;
const elapsed = () =>
  startedAt === null ? null : performance.now() - startedAt;

export function RisingMark({ className }: { className?: string }) {
  // null: esperando o app aparecer; número: ms já decorridos ao montar
  // (negativo: falta esse tanto, e o atraso do CSS espera sozinho).
  const [offset, setOffset] = useState(elapsed);

  // Layout effect: o Next guarda a tela anterior escondida e, na volta, a
  // animação do CSS recomeçaria; aqui ela já volta parada.
  useLayoutEffect(() => {
    let timer = 0;
    const finish = () => {
      timer = window.setTimeout(
        () => setOffset(RISE_MS),
        Math.max(RISE_MS - (elapsed() ?? 0), 0),
      );
    };
    if (startedAt !== null) {
      finish();
      return () => window.clearTimeout(timer);
    }
    // Espera o carregamento começar a sair, senão subia escondida.
    const start = () => {
      const wait = startedAt === null ? headerShowsIn() : 0;
      if (wait === null) {
        timer = window.setTimeout(start, 40);
        return;
      }
      startedAt ??= performance.now() + wait;
      setOffset(performance.now() - startedAt);
      finish();
    };
    timer = window.setTimeout(start, 0);
    return () => window.clearTimeout(timer);
  }, []);

  if (offset !== null && offset >= RISE_MS)
    return <VetraMark className={className} />;

  return (
    <span
      aria-hidden="true"
      className={cn(
        'vetra-rise relative inline-block shrink-0',
        offset !== null && 'is-rising',
        className,
      )}
    >
      {BARS.map((bar, index) => (
        <span
          key={bar.height}
          className="absolute inset-0"
          style={{
            // O chão das barras corta o que ainda não subiu.
            clipPath: `inset(0 ${percent(bar.right)} ${percent(64)} ${percent(bar.left)})`,
          }}
        >
          <span
            className="vetra-rise-bar absolute inset-0"
            style={
              {
                '--rise-from': percent(bar.height),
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
