import { describe, expect, it } from 'vitest';
import type { RecurringExpense } from './expense-insights';
import { matchSubscriptions, type ChargeEntry } from './subscription-charges';
import {
  daysUntil,
  filterBoard,
  subscriptionBoard,
} from './subscription-board';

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

const charge = (over: Partial<ChargeEntry>): ChargeEntry => ({
  id: 'e1',
  entry_type: 'expense',
  amount: 20,
  description: 'Netflix',
  account: 'Nubank',
  occurred_at: '2026-12-05T15:00:00Z',
  ...over,
});

const today = '2026-12-17';
const items = [
  sub({ merchant: 'Netflix', next_date: '2026-12-05', billing_day: 5 }),
  sub({ merchant: 'Spotify', next_date: '2026-12-22', billing_day: 22 }),
  sub({ merchant: 'Deezer', next_date: '2026-12-02', billing_day: 2 }),
  sub({
    merchant: 'Max',
    next_date: '2026-12-22',
    billing_day: 22,
    paid_by_me: false,
    account: 'Outra pessoa',
  }),
  sub({ merchant: 'Globoplay', active: false }),
  sub({
    merchant: 'Prime',
    frequency: 'yearly',
    next_date: '2027-03-10',
    billing_day: 10,
    amount: 120,
  }),
];
const board = subscriptionBoard(
  items,
  matchSubscriptions(
    items.filter((item) => item.active),
    [charge({ description: 'NETFLIX.COM', amount: 21.9 })],
    today,
  ),
  today,
);

describe('subscriptionBoard', () => {
  it('ordena atrasadas, a pagar, pagas, de outra pessoa, depois e pausadas', () => {
    expect(board.entries.map((e) => [e.item.merchant, e.kind])).toEqual([
      ['Deezer', 'late'],
      ['Spotify', 'due'],
      ['Netflix', 'paid'],
      ['Max', 'other'],
      ['Prime', 'later'],
      ['Globoplay', 'paused'],
    ]);
  });

  it('os dias têm só as cobranças do mês, com o tom do pior estado', () => {
    expect(board.days.map((d) => [d.day, d.tone, d.entries.length])).toEqual([
      ['2026-12-02', 'late', 1],
      ['2026-12-05', 'paid', 1],
      ['2026-12-22', 'due', 2],
    ]);
  });

  it('reserva por cartão: a paga no cartão onde caiu, a pagar no cadastrado', () => {
    expect(
      board.reserve.map((r) => [r.account, r.left.toNumber(), r.count]),
    ).toEqual([
      ['Itaú Crédito', 40, 2],
      ['Nubank', 0, 0],
    ]);
  });

  it('compromisso só com as ativas pagas por você', () => {
    expect(board.monthlyTotal.toNumber()).toBe(70);
    expect(board.annualTotal.toNumber()).toBe(840);
  });
});

describe('filterBoard', () => {
  const names = (list: ReturnType<typeof filterBoard>) =>
    list.map((e) => e.item.merchant);
  it('filtra por estado', () => {
    expect(names(filterBoard(board.entries, 'pending', null))).toEqual([
      'Deezer',
      'Spotify',
    ]);
    expect(names(filterBoard(board.entries, 'paid', null))).toEqual([
      'Netflix',
    ]);
    expect(names(filterBoard(board.entries, 'others', null))).toEqual(['Max']);
    expect(names(filterBoard(board.entries, 'paused', null))).toEqual([
      'Globoplay',
    ]);
    expect(filterBoard(board.entries, 'all', null)).toHaveLength(6);
  });
  it('o dia escolhido manda sobre o filtro', () => {
    expect(names(filterBoard(board.entries, 'paid', '2026-12-22'))).toEqual([
      'Spotify',
      'Max',
    ]);
  });
});

describe('daysUntil', () => {
  it('conta dias inteiros', () => {
    expect(daysUntil('2026-12-22', today)).toBe(5);
    expect(daysUntil('2026-12-15', today)).toBe(-2);
    expect(daysUntil(today, today)).toBe(0);
  });
});
