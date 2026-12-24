'use client';

import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type Ref,
} from 'react';
import { cn } from '@/lib/utils';

/* Páginas lado a lado que seguem o dedo. Ao soltar, encaixa com
   desaceleração; arrasto rápido ou além de 1/5 da largura troca de página.
   Toque numa aba distante passa por cada aba do caminho.
   Durante o deslize só muda `transform`:
   - `onChange` só no fim da animação (re-render no meio travava);
   - a altura não anima: no começo do movimento vira a maior das duas
     páginas e, no fim, a da página que ficou. Nada vem abaixo da fileira,
     então isso não aparece, e o quadro não tem layout nenhum (antes a
     altura mudava a cada quadro e recalculava a página inteira);
   - indo para uma página mais curta com a tela rolada até embaixo, a
     rolagem sobe junto com o deslize, até o fim dela. Encolher no fim sem
     isso fazia o navegador puxar a rolagem de uma vez, e a página pulava. Se a conta errar, `fit` devolve o que o
     navegador puxou e a sobra sai quando a pessoa rola para cima;
   - movimento aplicado uma vez por quadro (rAF);
   - recorte reto (`overflow: clip`).
   `touch-action: pan-y`: rolagem vertical é do navegador.
   `control` deixa outro elemento (a pílula das abas) arrastar as páginas:
   `scrub` posiciona sem transição, `release` encaixa com o embalo do dedo. */

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
/** Uma aba de distância; cada aba a mais no caminho soma `STEP_MS`. */
const BASE_MS = 360;
const STEP_MS = 160;
/** Maior sobra que `fit` segura, em parte da altura da tela. */
const HOLD_MAX = 0.15;

export type PagerControl = {
  /** Posição em páginas (fracionária), aplicada já, sem transição. */
  scrub: (position: number) => void;
  /** Solta na `position`; `velocity` em páginas por ms (positivo = adiante). */
  release: (position: number, velocity: number) => void;
};

export function SwipePager({
  index,
  onChange,
  pages,
  onPlace,
  ref,
  className,
  pageClassName,
}: {
  index: number;
  onChange: (index: number) => void;
  pages: ReactNode[];
  /**
   * Posição da fileira em páginas (fracionária) e a transição CSS, para quem
   * anda junto (a pílula das abas).
   */
  onPlace?: (position: number, transition: string) => void;
  /** Controle externo (`scrub`/`release`). */
  ref?: Ref<PagerControl>;
  className?: string;
  /** Classe de cada página (o fundo do cartão vai nela). */
  pageClassName?: string;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  // Animando um encaixe: a altura é da animação, não do observador.
  const moving = useRef(false);
  // Página na tela (pode estar à frente do `index` durante a animação).
  const shown = useRef(index);
  const settleTimer = useRef(0);
  const frame = useRef(0);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    at: number;
    dx: number;
    width: number;
    axis: 'x' | 'y' | null;
  } | null>(null);
  // Depois de um arrasto de lado, o toque não vira clique num item.
  const dragged = useRef(false);
  const count = pages.length;

  const width = () => viewportRef.current?.clientWidth || 1;

  const heightOf = (page: number) => pageRefs.current[page]?.offsetHeight ?? 0;
  // Altura já aberta para o movimento: as páginas que cabem nela.
  const opened = useRef<{ from: number; to: number } | null>(null);

  /** Abre a altura para caber `from`…`to` (uma vez por movimento). */
  const open = (from: number, to: number) => {
    const viewport = viewportRef.current;
    const lo = Math.max(0, Math.min(from, to));
    const hi = Math.min(count - 1, Math.max(from, to));
    const known = opened.current;
    if (!viewport || (known && known.from <= lo && known.to >= hi)) return;
    const range = {
      from: Math.min(lo, known?.from ?? lo),
      to: Math.max(hi, known?.to ?? hi),
    };
    opened.current = range;
    stopShrinking();
    let height = 0;
    for (let page = range.from; page <= range.to; page++)
      height = Math.max(height, heightOf(page));
    viewport.style.height = `${height}px`;
  };

  // Rolagem subindo junto com o deslize.
  const scrollFrame = useRef(0);
  /** Onde a rolagem termina; `null` parada. */
  const scrollEnd = useRef<number | null>(null);
  const stopScroll = () => {
    window.cancelAnimationFrame(scrollFrame.current);
    scrollEnd.current = null;
  };
  /** Sobe a rolagem `distance` px em `duration` ms, na curva do deslize. */
  const scrollUp = (distance: number, duration: number) => {
    stopScroll();
    const from = window.scrollY;
    scrollEnd.current = from - distance;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / Math.max(1, duration));
      const eased = 1 - (1 - t) ** 4;
      window.scrollTo({ top: from - distance * eased, behavior: 'instant' });
      if (t < 1) scrollFrame.current = window.requestAnimationFrame(step);
      else scrollEnd.current = null;
    };
    scrollFrame.current = window.requestAnimationFrame(step);
  };
  /** Quanto a rolagem passaria do fim se a fileira tivesse `height` px. */
  const overflowAt = (height: number) => {
    const viewport = viewportRef.current;
    const root = document.scrollingElement ?? document.documentElement;
    if (!viewport) return 0;
    const shrink = viewport.offsetHeight - height;
    if (shrink <= 0) return 0;
    return Math.max(
      0,
      window.scrollY - (root.scrollHeight - shrink - root.clientHeight),
    );
  };

  // Rede de segurança: altura devolvida por `fit` até a pessoa rolar.
  const shrinking = useRef<(() => void) | null>(null);
  const stopShrinking = () => {
    if (!shrinking.current) return;
    window.removeEventListener('scroll', shrinking.current);
    shrinking.current = null;
  };

  /** Parado: a altura é a da página na tela. */
  const fit = () => {
    const viewport = viewportRef.current;
    opened.current = null;
    stopShrinking();
    if (!viewport) return;
    const target = heightOf(shown.current);
    const y = window.scrollY;
    viewport.style.height = `${target}px`;
    // Ler a rolagem aplica o layout: se o navegador a puxou, devolve antes
    // de desenhar.
    const lost = y - window.scrollY;
    if (lost < 0.5) return;
    // Só para sobra pequena: com o conteúdo bem mais curto (troca de dia nos
    // últimos gastos), devolver deixaria a tela inteira no vazio.
    if (lost > window.innerHeight * HOLD_MAX) return;
    viewport.style.height = `${target + lost}px`;
    window.scrollTo({ top: y, behavior: 'instant' });
    let queued = 0;
    const onScroll = () => {
      if (queued) return;
      queued = window.requestAnimationFrame(() => {
        queued = 0;
        if (shrinking.current !== onScroll) return;
        const extra = Math.max(0, lost - Math.max(0, y - window.scrollY));
        viewport.style.height = `${target + extra}px`;
        if (!extra) stopShrinking();
      });
    };
    shrinking.current = onScroll;
    window.addEventListener('scroll', onScroll, { passive: true });
  };

  /** Põe a fileira em `page` deslocada `dx` px. */
  const place = (page: number, dx: number, duration: number) => {
    const track = trackRef.current;
    const viewport = viewportRef.current;
    const timing = duration ? `${duration}ms ${EASE}` : '';
    if (track) {
      track.style.transition = timing ? `transform ${timing}` : 'none';
      track.style.transform = `translate3d(${-page * width() + dx}px, 0, 0)`;
    }
    // Lido pelo deslize entre telas (bottom-tab-bar.tsx): na ponta, o
    // arrasto para fora troca de tela em vez de esticar a fileira.
    if (viewport) viewport.dataset.page = String(page);
    if (dx) open(page, page + (dx < 0 ? 1 : -1));
    onPlace?.(page - dx / width(), timing);
  };

  /** Desliza até `page`, passando pelas do caminho; no fim, avisa o React. */
  const settle = (page: number, notify: boolean, forced?: number) => {
    window.clearTimeout(settleTimer.current);
    const distance = Math.max(1, Math.abs(page - shown.current));
    const duration = forced ?? BASE_MS + (distance - 1) * STEP_MS;
    open(shown.current, page);
    // Mais curta e rolada até embaixo: sobe junto, para não pular no fim.
    const over = overflowAt(heightOf(page));
    if (over > 0) scrollUp(over, duration);
    place(page, 0, duration);
    shown.current = page;
    moving.current = true;
    settleTimer.current = window.setTimeout(() => {
      moving.current = false;
      // O último quadro da rolagem pode chegar depois do fim do deslize.
      if (scrollEnd.current !== null) {
        const end = scrollEnd.current;
        stopScroll();
        window.scrollTo({ top: end, behavior: 'instant' });
      }
      fit();
      if (notify) onChange(page);
    }, duration);
  };

  // A aba mudou por toque (o React mudou primeiro): desliza até ela.
  const followIndex = useEffectEvent((next: number) => {
    if (next !== shown.current) settle(next, false);
  });
  useLayoutEffect(() => followIndex(index), [index]);

  // Primeira posição, e de novo se a largura mudar (girar o celular).
  const placeShown = useEffectEvent(() => {
    place(shown.current, 0, 0);
    fit();
  });
  const fitShown = useEffectEvent(() => {
    if (drag.current || moving.current) return;
    fit();
  });
  useLayoutEffect(() => {
    placeShown();
    const viewport = viewportRef.current;
    if (!viewport) return;
    let last = viewport.clientWidth;
    const observer = new ResizeObserver(() => {
      if (viewport.clientWidth === last) return;
      last = viewport.clientWidth;
      placeShown();
    });
    observer.observe(viewport);
    // A página atual mudou de altura: acompanha sem animar.
    const pagesObserver = new ResizeObserver(() => fitShown());
    pageRefs.current.forEach((page) => page && pagesObserver.observe(page));
    return () => {
      observer.disconnect();
      pagesObserver.disconnect();
    };
  }, []);

  // Controle externo: refeito a cada render para usar o `index` e o `onChange` atuais.
  useImperativeHandle(ref, () => {
    const clamp = (value: number) => Math.min(count - 1, Math.max(0, value));
    return {
      scrub: (position) => {
        window.clearTimeout(settleTimer.current);
        moving.current = true;
        const at = clamp(position);
        const page = Math.min(count - 1, Math.floor(at));
        place(page, -(at - page) * width(), 0);
      },
      release: (position, velocity) => {
        // Projeta ~140 ms de embalo e encaixa na página mais perto.
        const next = clamp(Math.round(position + velocity * 140));
        const remaining = Math.abs(next - clamp(position));
        settle(
          next,
          next !== index,
          Math.round(Math.min(BASE_MS, 160 + remaining * 260)),
        );
      },
    };
  });

  useEffect(
    () => () => {
      window.clearTimeout(settleTimer.current);
      window.cancelAnimationFrame(frame.current);
      stopScroll();
      stopShrinking();
    },
    [],
  );

  const release = () => {
    const state = drag.current;
    drag.current = null;
    window.cancelAnimationFrame(frame.current);
    if (!state || state.axis !== 'x') return;
    const speed = state.dx / Math.max(1, performance.now() - state.at);
    const far =
      Math.abs(state.dx) > state.width * 0.2 || Math.abs(speed) > 0.45;
    const from = shown.current;
    const next = far
      ? Math.min(count - 1, Math.max(0, from + (state.dx < 0 ? 1 : -1)))
      : from;
    settle(next, next !== index);
  };

  return (
    <div
      ref={viewportRef}
      data-swipe-pager={count}
      className={cn('touch-pan-y overflow-clip', className)}
      onPointerDown={(event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        // Dedo na tela: a rolagem é dele.
        stopScroll();
        dragged.current = false;
        drag.current = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          at: performance.now(),
          dx: 0,
          width: width(),
          axis: null,
        };
      }}
      onPointerMove={(event) => {
        const state = drag.current;
        if (!state || state.id !== event.pointerId) return;
        const dx = event.clientX - state.x;
        const dy = event.clientY - state.y;
        if (!state.axis) {
          // Decide a direção no primeiro movimento real; vertical não é nosso.
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          if (Math.abs(dy) >= Math.abs(dx)) {
            drag.current = null;
            return;
          }
          // Na primeira ou na última página, puxar para fora é o deslize
          // entre telas, não daqui.
          const page = shown.current;
          if ((page === 0 && dx > 0) || (page === count - 1 && dx < 0)) {
            drag.current = null;
            return;
          }
          state.axis = 'x';
          // Recomeça a contar daqui, para a velocidade ser a do arrasto.
          state.at = performance.now();
          window.clearTimeout(settleTimer.current);
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // Sem captura, o arrasto segue enquanto o dedo está aqui dentro.
          }
        }
        dragged.current = true;
        const page = shown.current;
        const edge = (page === 0 && dx > 0) || (page === count - 1 && dx < 0);
        state.dx = edge ? dx * 0.3 : dx;
        // Uma vez por quadro, por mais eventos que o dedo mande.
        window.cancelAnimationFrame(frame.current);
        frame.current = window.requestAnimationFrame(() => {
          if (drag.current === state) place(page, state.dx, 0);
        });
      }}
      onPointerUp={release}
      onPointerCancel={() => {
        drag.current = null;
        window.cancelAnimationFrame(frame.current);
        settle(shown.current, shown.current !== index);
      }}
      onClickCapture={(event) => {
        if (!dragged.current) return;
        dragged.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div
        ref={trackRef}
        className="flex items-start [backface-visibility:hidden] will-change-transform"
      >
        {pages.map((page, position) => (
          <div
            key={position}
            ref={(node) => {
              pageRefs.current[position] = node;
            }}
            aria-hidden={position !== index}
            inert={position !== index}
            className={cn(
              'w-full min-w-0 shrink-0 [contain:layout]',
              pageClassName,
            )}
          >
            {page}
          </div>
        ))}
      </div>
    </div>
  );
}
