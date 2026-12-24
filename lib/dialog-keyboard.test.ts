import { describe, expect, it } from 'vitest';
import { coveredHeight, isTallDialog, revealDelta } from './dialog-keyboard';

describe('modal com o teclado aberto', () => {
  it('só trava o modal que não cabe acima do teclado', () => {
    expect(isTallDialog(820, 900)).toBe(true);
    expect(isTallDialog(300, 900)).toBe(false);
  });

  it('mede o que ficou atrás do teclado', () => {
    expect(coveredHeight(860, 456)).toBe(404);
    expect(coveredHeight(400, 456)).toBe(0);
  });

  it('não rola quando o campo já aparece', () => {
    const area = { top: 60, bottom: 456 };
    expect(revealDelta({ fieldTop: 300, fieldBottom: 344, ...area })).toBe(0);
  });

  it('traz para cima o campo escondido e para baixo o que passou', () => {
    const area = { top: 60, bottom: 456 };
    expect(revealDelta({ fieldTop: 700, fieldBottom: 744, ...area })).toBe(312);
    expect(revealDelta({ fieldTop: 10, fieldBottom: 54, ...area })).toBe(-74);
  });

  it('campo maior que a área mostra o começo', () => {
    expect(
      revealDelta({ fieldTop: 200, fieldBottom: 900, top: 60, bottom: 456 }),
    ).toBe(116);
  });
});
