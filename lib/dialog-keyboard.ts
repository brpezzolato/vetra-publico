// Contas do modal com o teclado do celular aberto (components/dialog-keyboard.tsx).

/** Parte da tela que sobra com o teclado aberto, antes de medir de verdade. */
export const VISIBLE_ESTIMATE = 0.48;
/** Folga entre o campo em uso e a beirada da área visível. */
const FIELD_MARGIN = 24;

/** O modal não cabe na área que sobra: fica travado no tamanho que tinha. */
export const isTallDialog = (height: number, full: number) =>
  height > full * VISIBLE_ESTIMATE - 48;

/** Quanto do modal fica atrás do teclado. */
export const coveredHeight = (dialogBottom: number, visible: number) =>
  Math.max(0, Math.round(dialogBottom - visible));

/** Quanto rolar o modal para o campo caber entre `top` e `bottom`. */
export function revealDelta({
  fieldTop,
  fieldBottom,
  top,
  bottom,
}: {
  fieldTop: number;
  fieldBottom: number;
  top: number;
  bottom: number;
}) {
  if (fieldBottom > bottom - FIELD_MARGIN)
    // Campo mais alto que a área: vale o começo dele.
    return Math.min(
      fieldBottom - (bottom - FIELD_MARGIN),
      fieldTop - (top + FIELD_MARGIN),
    );
  if (fieldTop < top + FIELD_MARGIN) return fieldTop - (top + FIELD_MARGIN);
  return 0;
}
