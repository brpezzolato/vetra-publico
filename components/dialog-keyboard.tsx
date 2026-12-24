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
/** Quanto esperar o teclado depois do foco antes de desistir dele. */
const KEYBOARD_WAIT = 900;
/** Foco até este tempo depois do toque veio dele, e o teclado vai subir. */
const TAP_WINDOW = 700;

type Pin = { element: HTMLElement; top: number; height: number };

/**
 * Modal com o teclado do celular aberto. O iOS
 * encolhe a página com o teclado, e o modal, medido por ela, encolhia junto
 * até sobrar uma tirinha. Aqui ele fica travado no tamanho e no lugar que
 * tinha: a parte de baixo passa por trás do teclado, um respiro no fim deixa
 * rolar até o último botão e o campo em uso vem para a área visível. Modal que
 * cabe inteiro acima do teclado segue centralizado na área que sobra.
 *
 * Sem teclado na tela, nada disso pode sobrar: foco não garante teclado (foco
 * por código, "OK" do iOS, teclado físico), e o respiro esquecido virava um
 * vazio enorme no fim do modal.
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
    // Medidas de antes do teclado, para o que demora mais que a espera.
    let last: Pin | null = null;
    let tappedAt = -Infinity;
    let timers: number[] = [];

    const keyboardOpen = () => full - viewport.height > KEYBOARD_MIN;
    const clearTimers = () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers = [];
    };
    const focusedField = () => {
      const field = document.activeElement;
      return field?.matches(FIELD) ? field : null;
    };
    const pin = (next: Pin) => {
      dialog = next.element;
      top = next.top;
      last = next;
      dialog.style.height = `${next.height}px`;
      dialog.style.maxHeight = 'none';
      dialog.dataset.keyboard = 'open';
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
      // de cima, o iOS não rola a página para mostrá-lo. Só depois de um
      // toque: foco por código não abre o teclado.
      if (!keyboardOpen() && performance.now() - tappedAt > TAP_WINDOW) return;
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
      const field = focusedField();
      if (!field || !dialog.contains(field)) return;
      const rect = field.getBoundingClientRect();
      dialog.scrollTop += revealDelta({
        fieldTop: rect.top - offset,
        fieldBottom: rect.bottom - offset,
        top: Math.max(dialogTop, 0),
        bottom: visible,
      });
    };
    const engage = (field: Element) => {
      const target = field.closest<HTMLElement>('[data-slot="dialog-content"]');
      if (target !== dialog) release();
      if (!target) return;
      if (!dialog) {
        if (!keyboardOpen()) full = viewport.height;
        if (keyboardOpen() || !isTallDialog(target.offsetHeight, full)) return;
        // Medidas sem a escala da animação de abrir.
        pin({
          element: target,
          top: Number.parseFloat(getComputedStyle(target).top),
          height: target.offsetHeight,
        });
      }
      // O iOS nem sempre avisa o fim da animação do teclado.
      clearTimers();
      sync();
      timers = [250, 500].map((delay) => window.setTimeout(sync, delay));
      timers.push(
        window.setTimeout(() => {
          if (keyboardOpen()) sync();
          else release();
        }, KEYBOARD_WAIT),
      );
    };
    const onFocusIn = (event: FocusEvent) => {
      const field = event.target;
      if (field instanceof Element && field.matches(FIELD)) engage(field);
    };
    const onPointerUp = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest(`${FIELD}, label`)
      )
        tappedAt = performance.now();
    };
    // Teclado fechado com o campo ainda em foco: tocar nele de novo abre o
    // teclado sem um novo focusin.
    const onClick = (event: MouseEvent) => {
      const field = focusedField();
      if (field && field === event.target && !dialog) engage(field);
    };
    const onFocusOut = () => {
      clearTimers();
      timers = [
        window.setTimeout(() => {
          // Com o teclado ainda na tela, soltar agora encolheria o modal.
          if (!keyboardOpen()) release();
        }, 450),
        // Sem campo em foco não há teclado, mesmo que o iOS não avise.
        window.setTimeout(() => {
          if (!focusedField()) release();
        }, 1000),
      ];
    };
    const onResize = () => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        release();
        last = null;
        full = viewport.height;
        return;
      }
      if (keyboardOpen()) {
        const field = focusedField();
        if (!dialog && field && last?.element.contains(field)) pin(last);
        sync();
        return;
      }
      full = Math.max(full, viewport.height);
      if (viewport.height >= full - 1) release();
      // Pode ser o teclado começando a subir, ou a tela que o iOS não devolveu
      // inteira: confere de novo quando parar.
      else
        timers.push(
          window.setTimeout(() => {
            if (!keyboardOpen()) release();
          }, KEYBOARD_WAIT),
        );
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('pointerup', onPointerUp, true);
    document.addEventListener('click', onClick);
    viewport.addEventListener('resize', onResize);
    return () => {
      release();
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('pointerup', onPointerUp, true);
      document.removeEventListener('click', onClick);
      viewport.removeEventListener('resize', onResize);
    };
  }, []);
  return null;
}
