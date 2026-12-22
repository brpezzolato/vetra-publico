import Decimal from 'decimal.js';
import type { RecurringExpense } from './expense-insights';
import type { SubscriptionMatch } from './subscription-charges';

/* O mês das assinaturas: o que já foi pago, o que falta e em que dia.

   "Paga" quer dizer que a cobrança do banco deste mês apareceu
   (lib/subscription-charges.ts). Sem cobrança, o dia que já passou fica
   "a pagar" (dentro da folga de 3 dias) ou "atrasada"; nunca vira paga por
   suposição — a não ser quando a data cadastrada já foi para o mês que vem
   sem cobrança nenhuma conhecida, e aí a tela diz que não há cobrança
   vinculada. A anual só entra no mês em que cai. */

export type MonthState =
  /** A cobrança deste mês apareceu no banco. */
  | 'paid'
  /** O dia passou e a data já foi para o mês seguinte, sem cobrança achada. */
  | 'passed'
  /** Ainda vai cair (ou caiu há até 3 dias e o banco não mandou). */
  | 'due'
  /** Passou da folga e a cobrança não apareceu. */
  | 'late'
  /** Paga por outra pessoa: só o dia, sem conferência. */
  | 'other';

export type MonthEntry = {
  item: RecurringExpense;
  /** Dia da cobrança neste mês (ou o atrasado, se vier de antes). */
  day: string;
  state: MonthState;
  /** Valor cobrado de fato quando pago; o cadastrado nos outros casos. */
  amount: Decimal;
  /** Cartão onde caiu, quando pago. */
  account: string;
};

export type SubscriptionMonth = {
  month: string;
  /** Pagas e as que passaram sem cobrança, por dia. */
  paid: MonthEntry[];
  /** A pagar e atrasadas, por dia (atrasadas primeiro). */
  pending: MonthEntry[];
  /** Pagas por outra pessoa e que caem neste mês. */
  others: MonthEntry[];
  /** Anuais que não caem neste mês, com a próxima data. */
  later: { item: RecurringExpense; day: string }[];
  paused: RecurringExpense[];
  paidTotal: Decimal;
  pendingTotal: Decimal;
};

const daysIn = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** O dia de cobrança dentro do mês (31 vira 30 em novembro). */
export const dayInMonth = (month: string, billingDay: number) =>
  `${month}-${String(Math.min(Math.max(billingDay, 1), daysIn(month))).padStart(2, '0')}`;

const byDay = (a: MonthEntry, b: MonthEntry) =>
  a.day.localeCompare(b.day) ||
  a.item.merchant.localeCompare(b.item.merchant, 'pt-BR');

export function subscriptionMonth(
  items: RecurringExpense[],
  matches: Map<string, SubscriptionMatch>,
  today: string,
): SubscriptionMonth {
  const month = today.slice(0, 7);
  const paid: MonthEntry[] = [];
  const pending: MonthEntry[] = [];
  const others: MonthEntry[] = [];
  const later: SubscriptionMonth['later'] = [];
  const paused: RecurringExpense[] = [];

  for (const item of items) {
    if (!item.active) {
      paused.push(item);
      continue;
    }
    const match = matches.get(item.id);
    const nextDate = match?.nextDate ?? item.next_date;
    const yearly = item.frequency === 'yearly';
    const base = {
      item,
      amount: new Decimal(item.amount),
      account: item.account,
    };

    if (item.paid_by_me === false) {
      const day = yearly ? nextDate : dayInMonth(month, item.billing_day);
      if (day.startsWith(month)) others.push({ ...base, day, state: 'other' });
      else later.push({ item, day });
      continue;
    }

    if (match?.lastDay?.startsWith(month) && match.last) {
      paid.push({
        ...base,
        day: match.lastDay,
        state: 'paid',
        amount: new Decimal(match.last.amount),
        account: match.last.account,
      });
      continue;
    }
    if (match?.status === 'late') {
      pending.push({ ...base, day: nextDate, state: 'late' });
      continue;
    }
    if (nextDate.startsWith(month)) {
      pending.push({ ...base, day: nextDate, state: 'due' });
      continue;
    }
    if (yearly) {
      later.push({ item, day: nextDate });
      continue;
    }
    // Mensal com a data já no mês seguinte e nenhuma cobrança deste mês:
    // o dia daqui passou sem o banco mostrar nada.
    paid.push({
      ...base,
      day: dayInMonth(month, match?.billingDay ?? item.billing_day),
      state: 'passed',
    });
  }

  paid.sort(byDay);
  pending.sort(
    (a, b) =>
      Number(b.state === 'late') - Number(a.state === 'late') || byDay(a, b),
  );
  others.sort(byDay);
  later.sort((a, b) => a.day.localeCompare(b.day));
  const sum = (list: MonthEntry[]) =>
    list.reduce((total, entry) => total.plus(entry.amount), new Decimal(0));
  return {
    month,
    paid,
    pending,
    others,
    later,
    paused,
    paidTotal: sum(paid.filter((entry) => entry.state === 'paid')),
    pendingTotal: sum(pending),
  };
}
