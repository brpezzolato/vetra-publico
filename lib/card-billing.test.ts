import { describe, expect, it } from 'vitest';
import { BANKS } from './banks';
import { billingRule, suggestedClosingDay } from './card-billing';

describe('regras de fechamento', () => {
  it('todo banco do acervo tem uma regra', () => {
    for (const bank of BANKS)
      expect(billingRule(bank.id).days).toBeGreaterThan(0);
    expect(billingRule('other').days).toBe(7);
  });
  it('sugere o fechamento a partir do vencimento', () => {
    expect(suggestedClosingDay('nubank', 15)).toBe(8);
    expect(suggestedClosingDay('itau', 10)).toBe(4);
    // Vencimento no começo do mês: fecha no fim do mês anterior.
    expect(suggestedClosingDay('bradesco', 5)).toBe(28);
  });
});
