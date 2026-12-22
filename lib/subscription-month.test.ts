import { describe, expect, it } from 'vitest';
import type { RecurringExpense } from './expense-insights';
import { matchSubscriptions, type ChargeEntry } from './subscription-charges';
import { dayInMonth, subscriptionMonth } from './subscription-month';

const sub = (over: Partial<RecurringExpense>): RecurringExpense => ({
  id: over.merchant ?? 's',
  merchant: 'Netflix',
  account: 'Itaú Crédito',
  amount: 20,
  next_date: '2026-12-05',
  billing_day: 5,
  frequency: 'monthly',
  paid_by_me: true,
  active: true,
  ...over,
});

let seq = 0;
const charge = (over: Partial<ChargeEntry>): ChargeEntry => ({
  id: `e${++seq}`,
  entry_type: 'expense',
  amount: 20,
  description: 'Netflix',
  account: 'Nubank',
  occurred_at: '2026-12-05T15:00:00Z',
  ...over,
});

const run = (
  items: RecurringExpense[],
  entries: ChargeEntry[],
  today: string,
) => subscriptionMonth(items, matchSubscriptions(items, entries, today), today);

describe('subscriptionMonth', () => {
  it('separa pagas, a pagar e atrasadas do mês', () => {
    const items = [
      sub({ merchant: 'Netflix', next_date: '2026-12-05', billing_day: 5 }),
      sub({ merchant: 'Spotify', next_date: '2026-12-22', billing_day: 22 }),
      sub({ merchant: 'Deezer', next_date: '2026-12-02', billing_day: 2 }),
    ];
    const month = run(
      items,
      [charge({ description: 'NETFLIX.COM', amount: 21.9 })],
      '2026-12-17',
    );
    expect(month.paid.map((e) => [e.item.merchant, e.day, e.state])).toEqual([
      ['Netflix', '2026-12-05', 'paid'],
    ]);
    expect(month.paid[0].account).toBe('Nubank');
    expect(month.paidTotal.toNumber()).toBe(21.9);
    expect(month.pending.map((e) => [e.item.merchant, e.state])).toEqual([
      ['Deezer', 'late'],
      ['Spotify', 'due'],
    ]);
    expect(month.pendingTotal.toNumber()).toBe(40);
  });

  it('anual só entra no mês em que cai; pausada e de outra pessoa à parte', () => {
    const items = [
      sub({
        merchant: 'Domínio',
        frequency: 'yearly',
        next_date: '2027-03-10',
        billing_day: 10,
      }),
      sub({ merchant: 'Max', active: false }),
      sub({ merchant: 'Globoplay', paid_by_me: false, billing_day: 31 }),
    ];
    const month = run(items, [], '2026-11-17');
    expect(month.later.map((e) => e.day)).toEqual(['2027-03-10']);
    expect(month.paused.map((e) => e.merchant)).toEqual(['Max']);
    expect(month.others.map((e) => e.day)).toEqual(['2026-11-30']);
    expect(month.paid).toEqual([]);
    expect(month.pending).toEqual([]);
  });

  it('data já no mês seguinte sem cobrança fica como passou, sem somar', () => {
    const items = [
      sub({ merchant: 'Academia', next_date: '2027-01-03', billing_day: 3 }),
    ];
    const month = run(items, [], '2026-12-17');
    expect(month.paid.map((e) => [e.day, e.state])).toEqual([
      ['2026-12-03', 'passed'],
    ]);
    expect(month.paidTotal.toNumber()).toBe(0);
  });

  it('dia 31 vira o último dia do mês', () => {
    expect(dayInMonth('2027-02', 31)).toBe('2027-02-28');
    expect(dayInMonth('2026-12', 31)).toBe('2026-12-31');
  });
});
