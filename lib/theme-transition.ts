import { flushSync } from 'react-dom';

/* Troca de tema em círculo: o tema novo nasce no ponto do toque e cresce até
   cobrir a tela, por cima do antigo (View Transitions). As regras de CSS estão
   no globals.css, presas a `data-theme-transition`. */

const DURATION_MS = 600;
let active: ViewTransition | null = null;

/** Raio que alcança o canto mais distante do ponto. */
export function coverRadius(
  x: number,
  y: number,
  width: number,
  height: number,
) {
  return Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y)));
}

/** Ponto do toque; pelo teclado não há ponto, vale o centro do botão. */
function originOf(event: {
  detail: number;
  clientX: number;
  clientY: number;
  currentTarget: Element;
}) {
  if (event.detail > 0) return { x: event.clientX, y: event.clientY };
  const box = event.currentTarget.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

/** Muda o tema; `apply` atualiza o estado do React no mesmo instante. */
export function switchTheme(
  dark: boolean,
  event: Parameters<typeof originOf>[0],
  apply: () => void,
) {
  const root = document.documentElement;
  const change = () => {
    flushSync(apply);
    root.classList.toggle('dark', dark);
    root.style.colorScheme = dark ? 'dark' : 'light';
  };
  if (
    !document.startViewTransition ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return change();

  const { x, y } = originOf(event);
  const radius = coverRadius(x, y, window.innerWidth, window.innerHeight);
  // Toque repetido: a animação anterior termina na hora.
  active?.skipTransition();
  root.dataset.themeTransition = '';
  const transition = document.startViewTransition(change);
  active = transition;
  transition.ready
    .then(() =>
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${radius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: DURATION_MS,
          easing: 'ease-in-out',
          pseudoElement: '::view-transition-new(root)',
        },
      ),
    )
    // Pulada (aba escondida, outro toque): o tema já mudou.
    .catch(() => undefined);
  const done = () => {
    if (active !== transition) return;
    active = null;
    delete root.dataset.themeTransition;
  };
  transition.finished.then(done, done);
}
