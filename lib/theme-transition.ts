import { flushSync } from 'react-dom';

/* Troca de tema em círculo: o tema novo nasce no ponto do toque e cresce até
   cobrir a tela, por cima do antigo (View Transitions). As regras de CSS estão
   no globals.css, presas a `data-theme-transition`. */

const DURATION_MS = 600;
/** Meia altura da faixa do relógio. */
const EDGE_PX = 28;
let active: ViewTransition | null = null;
let releaseEdge: (() => void) | null = null;

/** Cor de quem está na beirada de cima da tela agora. */
function edgeColour() {
  let element = document.elementFromPoint(window.innerWidth / 2, 1);
  while (element) {
    const colour = getComputedStyle(element).backgroundColor;
    if (colour && colour !== 'transparent' && !/[,/] ?0\)$/.test(colour))
      return colour;
    element = element.parentElement;
  }
  return getComputedStyle(document.body).backgroundColor;
}

/**
 * No app instalado, o iPhone pinta a faixa do relógio com a cor do que está no
 * topo da página, por cima da animação. A página já é do tema novo no primeiro
 * quadro, então a faixa ficava com a cor invertida até o círculo subir.
 * Enquanto isso, o fundo do body e uma tira no topo seguram a cor antiga. A tira tem nome próprio na transição, escondido no
 * globals.css: só o sistema a vê, a animação não.
 */
function holdEdge(colour: string) {
  const strip = document.createElement('div');
  strip.className = 'vetra-theme-edge';
  strip.setAttribute('aria-hidden', 'true');
  strip.style.backgroundColor = colour;
  document.body.append(strip);
  document.body.style.backgroundColor = colour;
  releaseEdge = () => {
    releaseEdge = null;
    strip.remove();
    document.body.style.backgroundColor = '';
  };
}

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
  releaseEdge?.();
  const colour = edgeColour();
  root.dataset.themeTransition = '';
  const transition = document.startViewTransition(() => {
    change();
    // Pulada antes de começar: outra troca já cuida do topo.
    if (active === transition) holdEdge(colour);
  });
  active = transition;
  transition.ready
    .then(() => {
      const circle = root.animate(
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
      );
      // Solta a cor antiga quando o círculo chega à faixa do relógio.
      const follow = () => {
        if (active !== transition) return;
        const progress = circle.effect?.getComputedTiming().progress ?? 1;
        if (progress * radius >= y - EDGE_PX) releaseEdge?.();
        else requestAnimationFrame(follow);
      };
      follow();
    })
    // Pulada (aba escondida, outro toque): o tema já mudou.
    .catch(() => undefined);
  const done = () => {
    if (active !== transition) return;
    active = null;
    releaseEdge?.();
    delete root.dataset.themeTransition;
  };
  transition.finished.then(done, done);
}
