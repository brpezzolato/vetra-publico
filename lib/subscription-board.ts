import Decimal from 'decimal.js';
import type { RecurringExpense } from './expense-insights';
import type { SubscriptionMatch } from './subscription-charges';
import {
  subscriptionMonth,
  type MonthEntry,
  type SubscriptionMonth,
} from './subscription-month';

/* A apresentação da tela de assinaturas em cima de subscriptionMonth: o
   estado de cada cartão da grade, os dias que têm cobrança e quanto deixar
   reservado em cada cartão. Nada de regra nova de cobrança aqui. */

export type BoardKind =
  | 'paid'
  | 'passed'
  | 'due'
  | 'late'
  | 'other'
  | 'later'
  | 'paused';

export type BoardEntry = {
  item: RecurringExpense;
  kind: BoardKind;
  /** Dia que vale para o cartão: o pago, o que vence ou a próxima data. */
  day: string;
  amount: Decimal;
  /** Onde a cobrança caiu (pago) ou o cartão cadastrado. */
  account: string;
};

export type BoardFilter = 'pending' | 'paid' | 'all' | 'others' | 'paused';

export type BoardDay = {
  day: string;
  entries: BoardEntry[];
  tone: 'late' | 'due' | 'paid' | 'other';
};

export type ReserveRow = {
  account: string;
  /** O que ainda vai cair neste cartão no mês. */
  left: Decimal;
  count: number;
  /** Tudo o que o cartão leva de assinatura no mês (pago + a pagar). */
  all: Decimal;
};

const ORDER: Record<BoardKind, number> = {
  late: 0,
  due: 1,
  paid: 2,
  passed: 2,
  other: 3,
  later: 4,
  paused: 5,
};

const toBoard = (entry: MonthEntry): BoardEntry => ({
  item: entry.item,
  kind: entry.state,
  day: entry.day,
  amount: entry.amount,
  account: entry.account,
});

const sum = (list: { amount: Decimal }[]) =>
  list.reduce((total, entry) => total.plus(entry.amount), new Decimal(0));

export type SubscriptionBoard = {
  month: SubscriptionMonth;
  entries: BoardEntry[];
  days: BoardDay[];
  reserve: ReserveRow[];
  /** Ativas pagas por você: compromisso por mês e por ano. */
  monthlyTotal: Decimal;
  annualTotal: Decimal;
};

export function subscriptionBoard(
  items: RecurringExpense[],
  matches: Map<string, SubscriptionMatch>,
  today: string,
): SubscriptionBoard {
  const month = subscriptionMonth(items, matches, today);
  const entries: BoardEntry[] = [
    ...month.pending.map(toBoard),
    ...month.paid.map(toBoard),
    ...month.others.map(toBoard),
    ...month.later.map(({ item, day }) => ({
      item,
      kind: item.paid_by_me === false ? ('other' as const) : ('later' as const),
      day,
      amount: new Decimal(item.amount),
      account: item.account,
    })),
    ...month.paused.map((item) => ({
      item,
      kind: 'paused' as const,
      day: item.next_date,
      amount: new Decimal(item.amount),
      account: item.account,
    })),
  ].sort(
    (a, b) =>
      ORDER[a.kind] - ORDER[b.kind] ||
      a.day.localeCompare(b.day) ||
      a.item.merchant.localeCompare(b.item.merchant, 'pt-BR'),
  );

  // Só os dias deste mês que têm cobrança (a atrasada de antes fica no dela).
  const byDay = new Map<string, BoardEntry[]>();
  for (const entry of entries) {
    if (!['paid', 'passed', 'due', 'late', 'other'].includes(entry.kind))
      continue;
    if (entry.kind === 'other' && !entry.day.startsWith(month.month)) continue;
    byDay.set(entry.day, [...(byDay.get(entry.day) ?? []), entry]);
  }
  const days = [...byDay]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, list]): BoardDay => {
      const kinds = new Set(list.map((entry) => entry.kind));
      return {
        day,
        entries: list,
        tone: kinds.has('late')
          ? 'late'
          : kinds.has('due')
            ? 'due'
            : kinds.has('paid') || kinds.has('passed')
              ? 'paid'
              : 'other',
      };
    });

  const cards = new Map<string, ReserveRow>();
  for (const entry of [...month.paid, ...month.pending]) {
    const row = cards.get(entry.account) ?? {
      account: entry.account,
      left: new Decimal(0),
      count: 0,
      all: new Decimal(0),
    };
    row.all = row.all.plus(entry.amount);
    if (entry.state === 'due' || entry.state === 'late') {
      row.left = row.left.plus(entry.amount);
      row.count += 1;
    }
    cards.set(entry.account, row);
  }
  const reserve = [...cards.values()].sort(
    (a, b) => b.left.comparedTo(a.left) || b.all.comparedTo(a.all),
  );

  const mine = items.filter((item) => item.active && item.paid_by_me !== false);
  const monthlyTotal = sum(
    mine.map((item) => ({
      amount:
        item.frequency === 'yearly'
          ? new Decimal(item.amount).div(12)
          : new Decimal(item.amount),
    })),
  );
  const annualTotal = sum(
    mine.map((item) => ({
      amount:
        item.frequency === 'yearly'
          ? new Decimal(item.amount)
          : new Decimal(item.amount).times(12),
    })),
  );

  return { month, entries, days, reserve, monthlyTotal, annualTotal };
}

/** Os cartões que cada filtro mostra (o dia escolhido manda sobre o filtro). */
export function filterBoard(
  entries: BoardEntry[],
  filter: BoardFilter,
  day: string | null,
): BoardEntry[] {
  if (day) return entries.filter((entry) => entry.day === day);
  return entries.filter((entry) => {
    switch (filter) {
      case 'pending':
        return entry.kind === 'due' || entry.kind === 'late';
      case 'paid':
        return entry.kind === 'paid' || entry.kind === 'passed';
      case 'others':
        return entry.item.paid_by_me === false && entry.kind !== 'paused';
      case 'paused':
        return entry.kind === 'paused';
      default:
        return true;
    }
  });
}

/** Dias de `today` até `day` (negativo se já passou). */
export const daysUntil = (day: string, today: string) =>
  Math.round(
    (Date.parse(`${day}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) /
      86_400_000,
  );
