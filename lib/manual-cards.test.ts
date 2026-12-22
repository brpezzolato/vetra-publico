import { describe, expect, it } from 'vitest';
import type { CardCycle } from './expense-insights';
import type { FinancialEntry } from './financial-tracker';
import { manualCardLimits, openingDay } from './manual-cards';
import type { PaymentCard } from './payment-cards';

const card = (extra: Partial<PaymentCard> = {}) =>
  ({
    account: 'Nubank',
    bank_id: 'nubank',
    kind: 'credit',
    credit_limit: 1000,
    ...extra,
  }) as PaymentCard;

const cycle: CardCycle = {
  account: 'Nubank',
  kind: 'credit',
  closing_day: 30,
  due_day: 6,
  closing_offset_days: null,
};

const purchase = (day: string, amount: number) =>
  ({
    id: day + amount,
    account: 'Nubank',
    entry_type: 'expense',
    amount,
    occurred_at: `${day}T15:00:00Z`,
  }) as unknown as FinancialEntry;

describe('limite do cartão', () => {
  it('abre no dia seguinte ao fechamento', () => {
    expect(openingDay(30)).toBe(31);
    expect(openingDay(31)).toBe(1);
  });

  it('limite disponível = informado − o que falta pagar', () => {
    const [limit] = manualCardLimits(
      {
        entries: [purchase('2026-12-07', 57.65), purchase('2026-12-08', 100)],
        cards: [card()],
        cycles: [cycle],
      },
      '2026-12-08',
    );
    expect(limit).toEqual({
      account: 'Nubank',
      credit_limit: '1000.00',
      available_limit: '842.35',
    });
  });

  it('pagamento lançado devolve o limite', () => {
    const [limit] = manualCardLimits(
      {
        entries: [purchase('2026-12-07', 200)],
        cards: [card()],
        cycles: [cycle],
        payments: [
          {
            account: 'Nubank',
            invoice_due: '2027-01-06',
            amount: 200,
            paid_at: '2026-12-20T12:00:00Z',
          } as never,
        ],
      },
      '2026-12-21',
    );
    expect(limit!.available_limit).toBe('1000.00');
  });

  it('sem limite informado, ou conta em vez de cartão: nada', () => {
    expect(
      manualCardLimits({
        entries: [],
        cards: [card({ credit_limit: null }), card({ kind: 'account' })],
        cycles: [cycle],
      }),
    ).toEqual([]);
  });
});
