import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { searchBenefitBrands } from './banks';
import { isMoneyAccount } from './benefits';
import { loadSafeToSpendInputs } from './safe-to-spend-query';

/** Cliente de mentira: devolve as linhas da tabela, sem filtrar. */
const clientWith = (tables: Record<string, unknown[]>) =>
  ({
    from: (table: string) => {
      const result = Promise.resolve({
        data: tables[table] ?? [],
        error: null,
      });
      const query: unknown = new Proxy(result, {
        get: (target, key) =>
          key === 'then' ? target.then.bind(target) : () => query,
      });
      return query;
    },
  }) as unknown as SupabaseClient;

const purchase = (account: string, amount: number) => ({
  account,
  amount,
  entry_type: 'expense',
  occurred_at: '2026-12-01T12:00:00-03:00',
  excluded_from_totals: false,
});

describe('benefícios', () => {
  it('compra e assinatura no vale não mexem no valor do dia', async () => {
    const inputs = await loadSafeToSpendInputs(
      clientWith({
        payment_cards: [
          { account: 'Nubank', kind: 'account' },
          { account: 'Caju Refeição', kind: 'account', benefit: 'refeicao' },
        ],
        daily_allowances: [{ day: '2026-12-01', allowance: 100 }],
        financial_entries: [
          purchase('Nubank', 20),
          purchase('Caju Refeição', 35),
        ],
        recurring_expenses: [
          { id: 'a', account: 'Nubank' },
          { id: 'b', account: 'Caju Refeição' },
        ],
      }),
      'u',
    );
    expect(inputs.spentByDay).toEqual({ '2026-12-01': '20.00' });
    expect(inputs.subscriptions.map((item) => item.id)).toEqual(['a']);
  });

  it('só a conta comum tem dinheiro de uso livre', () => {
    expect(isMoneyAccount({ kind: 'account' })).toBe(true);
    expect(isMoneyAccount({ kind: 'account', benefit: 'transporte' })).toBe(
      false,
    );
    expect(isMoneyAccount({ kind: 'credit' })).toBe(false);
  });

  it('acha a empresa pelo nome antigo', () => {
    expect(searchBenefitBrands('sodexo').map((brand) => brand.id)).toEqual([
      'pluxee',
    ]);
    expect(searchBenefitBrands('')).toHaveLength(18);
  });
});
