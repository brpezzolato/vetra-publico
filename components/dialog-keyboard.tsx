'use client';

import { useEffect } from 'react';
import {
  coveredHeight,
  isTallDialog,
  revealDelta,
  VISIBLE_ESTIMATE,
} from '@/lib/dialog-keyboard';

const FIELD =
  'textarea, input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="button"], [type="submit"])';
/** Diferença de altura a partir da qual é teclado, e não a barra do Safari. */
const KEYBOARD_MIN = 120;

/**
 * Modal com o teclado do celular aberto. O iOS
 * encolhe a página com o teclado, e o modal, medido por ela, encolhia junto
 * até sobrar uma tirinha. Aqui ele fica travado no tamanho e no lugar que
 * tinha: a parte de baixo passa por trás do teclado, um respiro no fim deixa
 * rolar até o último botão e o campo em uso vem para a área visível. Modal que
 * cabe inteiro acima do teclado segue centralizado na área que sobra.
 */
export function DialogKeyboard() {
  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    let full = viewport.height;
    let width = window.innerWidth;
    let dialog: HTMLElement | null = null;
    let top = 0;
    let timers: number[] = [];

    const keyboardOpen = () => full - viewport.height > KEYBOARD_MIN;
    const clearTimers = () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers = [];
    };
    const release = () => {
      clearTimers();
      if (!dialog) return;
      dialog.style.removeProperty('top');
      dialog.style.removeProperty('height');
      dialog.style.removeProperty('max-height');
      dialog.style.removeProperty('--vetra-keyboard-cover');
      delete dialog.dataset.keyboard;
      dialog = null;
    };
    const sync = () => {
      if (!dialog) return;
      if (!dialog.isConnected) {
        release();
        return;
      }
      // Antes de o teclado subir, vale a estimativa: com o campo já na parte
      // de cima, o iOS não rola a página para mostrá-lo.
      const visible = keyboardOpen()
        ? viewport.height
        : full * VISIBLE_ESTIMATE;
      const offset = keyboardOpen() ? viewport.offsetTop : 0;
      dialog.style.top = `${top + offset}px`;
      const height = dialog.offsetHeight;
      const dialogTop = top - height / 2;
      dialog.style.setProperty(
        '--vetra-keyboard-cover',
        `${coveredHeight(dialogTop + height, visible)}px`,
      );
      const field = document.activeElement;
      if (!field?.matches(FIELD) || !dialog.contains(field)) return;
      const rect = field.getBoundingClientRect();
      dialog.scrollTop += revealDelta({
        fieldTop: rect.top - offset,
        fieldBottom: rect.bottom - offset,
        top: Math.max(dialogTop, 0),
        bottom: visible,
      });
    };
    const onFocusIn = (event: FocusEvent) => {
      const field = event.target;
      if (!(field instanceof Element) || !field.matches(FIELD)) return;
      const target = field.closest<HTMLElement>('[data-slot="dialog-content"]');
      if (target !== dialog) release();
      if (!target) return;
      if (!dialog) {
        if (!keyboardOpen()) full = viewport.height;
        if (keyboardOpen() || !isTallDialog(target.offsetHeight, full)) return;
        dialog = target;
        // Medidas sem a escala da animação de abrir.
        top = Number.parseFloat(getComputedStyle(target).top);
        target.style.height = `${target.offsetHeight}px`;
        target.style.maxHeight = 'none';
        target.dataset.keyboard = 'open';
      }
      // O iOS nem sempre avisa o fim da animação do teclado.
      clearTimers();
      sync();
      timers = [250, 500, 900].map((delay) => window.setTimeout(sync, delay));
    };
    const onFocusOut = () => {
      clearTimers();
      timers = [
        window.setTimeout(() => {
          // Com o teclado ainda na tela, soltar agora encolheria o modal.
          if (!keyboardOpen()) release();
        }, 450),
      ];
    };
    const onResize = () => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        release();
        full = viewport.height;
        return;
      }
      if (keyboardOpen()) sync();
      else {
        full = Math.max(full, viewport.height);
        const field = document.activeElement;
        if (dialog && !(field?.matches(FIELD) && dialog.contains(field)))
          release();
      }
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    viewport.addEventListener('resize', onResize);
    return () => {
      release();
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      viewport.removeEventListener('resize', onResize);
    };
  }, []);
  return null;
}
