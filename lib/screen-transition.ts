'use client';

import { startTransition, useEffect, useState } from 'react';

/* Troca de tela pela barra de abas (toque, pílula ou deslize de lado).

   A tela nova entra deslizando (bottom-tab-bar.tsx, Web Animations em
   transform/opacity: roda no compositor, a 60 fps mesmo com o processador
   ocupado). Para a entrada não disputar o processador com a montagem, o
   que é pesado em cada tela (motor dos cofrinhos, listas longas) espera
   `useSettled()` virar true, logo depois da entrada. Abrir a tela de
   outro jeito (link, recarregar) não espera nada. */

/** Duração da entrada da tela nova, em ms. */
export const SCREEN_ENTER_MS = 260;

let pending: { at: number; dir: 1 | -1; taken: boolean } | null = null;

/** A barra de abas avisa que vai trocar de tela; `dir` 1 = a tela vem da direita. */
export function markScreenChange(dir: 1 | -1) {
  pending = { at: performance.now(), dir, taken: false };
}

/** Lida uma vez pela barra de abas quando a tela nova aparece. */
export function takeScreenChange() {
  if (!pending || pending.taken || performance.now() - pending.at > 4000)
    return null;
  pending.taken = true;
  return pending.dir;
}

// A montagem pode vir em partes (esqueleto, depois os dados): vale para
// tudo o que montar logo depois da troca.
const recent = () => pending !== null && performance.now() - pending.at < 1500;

/** False só enquanto a tela acabou de entrar pela barra de abas. */
export function useSettled() {
  const [settled, setSettled] = useState(() => !recent());
  useEffect(() => {
    if (settled) return;
    const timer = window.setTimeout(
      () => startTransition(() => setSettled(true)),
      SCREEN_ENTER_MS + 40,
    );
    return () => window.clearTimeout(timer);
  }, [settled]);
  return settled;
}
