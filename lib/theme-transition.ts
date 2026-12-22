import { flushSync } from 'react-dom';

/* Troca de tema em círculo: o tema novo nasce no ponto do toque e cresce por
   cima do antigo até cobrir a tela (as regras das camadas estão em
   app/globals.css). Sem suporte no navegador, ou com "reduzir movimento",
   troca direto. */

const DURATION_MS = 650;

type Point = { x: number; y: number };

/** Onde o círculo nasce: no toque ou, pelo teclado, no centro do botão. */
export function themeOrigin(event: {
  detail: number;
  clientX: number;
  clientY: number;
  currentTarget: Element;
}): Point {
  if (event.detail > 0) return { x: event.clientX, y: event.clientY };
  const box = event.currentTarget.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

/** Raio que alcança o canto mais distante da tela. */
export function coverRadius({ x, y }: Point, width: number, height: number) {
  return Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y)));
}

let current: ViewTransition | null = null;

export function switchTheme(origin: Point, apply: () => void) {
  if (
    typeof document.startViewTransition !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return apply();
  const root = document.documentElement;
  root.dataset.themeChange = 'true';
  // Um toque no meio da animação encerra a anterior e começa outra.
  const transition = document.startViewTransition(() => flushSync(apply));
  current = transition;
  const at = `at ${origin.x}px ${origin.y}px`;
  const radius = coverRadius(origin, window.innerWidth, window.innerHeight);
  transition.ready
    .then(() =>
      root.animate(
        {
          clipPath: [`circle(0px ${at})`, `circle(${radius}px ${at})`],
        },
        {
          duration: DURATION_MS,
          easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
          fill: 'both',
          pseudoElement: '::view-transition-new(root)',
        },
      ),
    )
    // Animação pulada pelo navegador: o tema já trocou.
    .catch(() => undefined);
  const done = () => {
    if (current !== transition) return;
    current = null;
    delete root.dataset.themeChange;
  };
  transition.finished.then(done, done);
}
