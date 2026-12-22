import { describe, expect, it } from 'vitest';
import type { CardInvoice, CreditCardInvoices } from './card-invoices';
import type { FinancialEntry } from './financial-tracker';
import { latestPurchases, openByMonth } from './invoice-overview';

const entry = (
  id: string,
  day: string,
  extra: Partial<FinancialEntry> = {},
): FinancialEntry => ({
  id,
  user_id: 'user',
  entry_type: 'expense',
  amount: '10.00',
  description: id,
  category: 'Outros',
  account: 'A',
  occurred_at: `${day}T15:00:00Z`,
  source: 'manual',
  created_at: '',
  updated_at: '',
  ...extra,
});
const invoice = (
  due: string,
  balance: string,
  entries: FinancialEntry[] = [],
) => ({ due, balance, entries }) as unknown as CardInvoice;
const card = (account: string, currentDue: string, invoices: CardInvoice[]) =>
  ({
    card: { account, bank_id: 'nubank' },
    current: invoices.find((item) => item.due === currentDue),
    invoices,
  }) as unknown as CreditCardInvoices;

describe('openByMonth', () => {
  it('soma os cartões por mês de vencimento, sem anteriores nem pagas', () => {
    const result = openByMonth([
      card('A', '2026-12-28', [
        invoice('2026-11-28', '99'),
        invoice('2026-12-28', '100.10'),
        invoice('2027-01-28', '50'),
      ]),
      card('B', '2027-01-05', [
        invoice('2027-01-05', '25.50'),
        invoice('2027-02-05', '0'),
      ]),
    ]);
    expect(result.map((item) => [item.month, item.total.toFixed(2)])).toEqual([
      ['2026-12', '100.10'],
      ['2027-01', '75.50'],
    ]);
  });
});

describe('latestPurchases', () => {
  it('junta os cartões, da mais nova, sem previstas, futuras nem repetidas', () => {
    const result = latestPurchases(
      [
        card('A', '2026-12-28', [
          invoice('2026-12-28', '1', [
            entry('velha', '2026-12-01'),
            entry('parcela-1', '2026-12-10', { installment_group_id: 'g' }),
          ]),
          invoice('2027-01-28', '1', [
            entry('parcela-2', '2026-12-10', { installment_group_id: 'g' }),
            entry('prevista', '2026-12-19', { projected: true }),
            entry('futura', '2027-01-10'),
          ]),
        ]),
        card('B', '2027-01-05', [
          invoice('2027-01-05', '1', [entry('nova', '2026-12-20')]),
        ]),
      ],
      '2026-12-20',
    );
    expect(result.map((item) => item.entry.id)).toEqual([
      'nova',
      'parcela-1',
      'velha',
    ]);
  });
});
