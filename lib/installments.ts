import Decimal from 'decimal.js';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildCreditCardInvoices,
  type CreditCardInvoices,
} from './card-invoices';
import { loadCardInvoiceInputs } from './card-invoices-query';
import { saoDate } from './expense-insights';
import type { PaymentCard } from './payment-cards';
import { countedAmount, fullAmount } from './entry-share';
import type { FinancialEntry } from './financial-tracker';

/* Parcelamentos: as parcelas que ainda vão ser pagas, pelas faturas
   (lib/card-invoices.ts), inclusive as previstas que o banco ainda não mandou.
   Cada parcela conta no mês do vencimento da fatura em que cai, e vale a
   parte do usuário (fora das contas não entra), como o resto do app. */

export type InstallmentPart = {
  plan: string;
  description: string;
  account: string;
  number: number;
  of: number;
  amount: string;
  /** Marcada como paga por ele (`installment_marks`). */
  paid: boolean;
  /** O app viu um pagamento que parece ser dela; só sugere, não marca. */
  suggested: boolean;
  /** Fora das contas: aparece, mas não soma em nada (valor cheio). */
  outside?: boolean;
};

export type InstallmentMonth = {
  /** Mês do vencimento, YYYY-MM. */
  month: string;
  /** Todas as parcelas do mês, pagas ou não. */
  total: string;
  /** Quanto delas já foi pago. */
  paid: string;
  /** Parcelas que vencem nesse mês. */
  count: number;
  /** As parcelas do mês: as que faltam primeiro, da maior para a menor. */
  parts: InstallmentPart[];
};

export type InstallmentPlan = {
  /** O grupo da compra (ou o id da parcela, sem grupo). */
  id: string;
  description: string;
  account: string;
  category: string;
  /** Valor de uma parcela. */
  amount: string;
  /** Número da próxima parcela a pagar. */
  next: number;
  of: number;
  /** Quantas faltam pagar, contando a próxima. */
  remaining: number;
  remainingTotal: string;
  /** Mês do vencimento da última. */
  lastMonth: string;
};

export type InstallmentSchedule = {
  months: InstallmentMonth[];
  plans: InstallmentPlan[];
  /** As compras fora das contas: aparecem à parte e não somam. */
  outsidePlans: InstallmentPlan[];
  /** Os meses das fora das contas, à parte, com o mesmo formato. */
  outsideMonths: InstallmentMonth[];
  /** Tudo o que falta pagar em parcelas (sem as já pagas). */
  total: string;
  /** O que falta das fora das contas, sem as marcadas como pagas. */
  outsideTotal: string;
};

const planKey = (entry: FinancialEntry) =>
  `${entry.account}:${entry.installment_group_id ?? entry.id}`;

const isPart = (entry: FinancialEntry) =>
  entry.entry_type === 'expense' &&
  (entry.installment_total ?? 0) > 1 &&
  !!entry.installment_number;

const CENTS = new Decimal('0.05');

/** A chave de uma parcela em `installment_marks`. */
export const markKey = (plan: string, number: number) => `${plan}#${number}`;

/**
 * Sugestão: quais parcelas da fatura o que já foi pago nela parece cobrir. Fatura sem saldo:
 * todas. Senão, um pagamento do valor de uma parcela é a antecipação dela
 * (PicPay, R$ 67,50 em 30/11/2026, a 2/6 da fatura de janeiro); fora isso,
 * o pago cobre as parcelas da maior para a menor enquanto couber. Pelo valor
 * cheio, que é o que o banco cobra.
 */
export function paidParts(
  entries: FinancialEntry[],
  paid: Decimal.Value,
  balance: Decimal.Value,
): Set<string> {
  const parts = entries.filter(isPart);
  if (new Decimal(balance).lte(0)) return new Set(parts.map((part) => part.id));
  let left = new Decimal(paid);
  if (left.lte(0)) return new Set();
  const exact = parts.find((part) =>
    fullAmount(part).minus(left).abs().lte(CENTS),
  );
  if (exact) return new Set([exact.id]);
  const covered = new Set<string>();
  for (const part of [...parts].sort((a, b) =>
    fullAmount(b).comparedTo(fullAmount(a)),
  ))
    if (fullAmount(part).lte(left.plus(CENTS))) {
      covered.add(part.id);
      left = left.minus(fullAmount(part));
    }
  return covered;
}

const sum = (values: Decimal[]) =>
  values.reduce((total, value) => total.plus(value), new Decimal(0));

/** Uma parcela a pagar, já sem a fatura: vai do servidor para a tela. */
export type RawInstallmentPart = {
  plan: string;
  description: string;
  account: string;
  category: string;
  number: number;
  of: number;
  /** Mês do vencimento da fatura, YYYY-MM. */
  month: string;
  /** A parte do usuário, sem fora das contas. */
  amount: string;
  /** Um pagamento antecipado parece ser dela (`paidParts`). */
  covered: boolean;
  /** Fora das contas: `amount` é o valor cheio e não soma em nada. */
  outside?: boolean;
};

/**
 * As parcelas das faturas ainda não quitadas que vencem deste mês em diante.
 * `today` em YYYY-MM-DD (São Paulo). Sem as marcações: a tela aplica as
 * dela na hora (`scheduleFromParts`), sem ir ao servidor a cada toque.
 */
export function installmentParts(
  cards: CreditCardInvoices[],
  today: string,
): RawInstallmentPart[] {
  const firstMonth = today.slice(0, 7);
  const parts: RawInstallmentPart[] = [];
  for (const { card, invoices } of cards)
    for (const invoice of invoices) {
      if (invoice.settled || invoice.due.slice(0, 7) < firstMonth) continue;
      const covered = paidParts(invoice.entries, invoice.paid, invoice.balance);
      for (const entry of invoice.entries) {
        if (!isPart(entry)) continue;
        // Fora das contas também aparece, com
        // o valor cheio e marcada, mas sem somar em nada.
        const outside = !!entry.excluded_from_totals;
        const value = outside ? fullAmount(entry) : countedAmount(entry);
        if (value.lte(0)) continue;
        const own = { ...entry, account: card.account };
        parts.push({
          plan: planKey(own),
          description: entry.description,
          account: card.account,
          category: entry.category,
          number: entry.installment_number!,
          of: entry.installment_total!,
          month: invoice.due.slice(0, 7),
          amount: value.toFixed(2),
          covered: covered.has(entry.id),
          ...(outside && { outside: true }),
        });
      }
    }
  return parts;
}

/** O cronograma, com as parcelas marcadas como pagas (`markKey`). */
export function installmentSchedule(
  cards: CreditCardInvoices[],
  today: string,
  marks: Set<string> = new Set(),
): InstallmentSchedule {
  return scheduleFromParts(installmentParts(cards, today), marks);
}

/** Puro e rápido: roda na tela a cada marcação. */
export function scheduleFromParts(
  raw: RawInstallmentPart[],
  marks: Set<string>,
): InstallmentSchedule {
  const all = raw.map((part) => {
    const paid = marks.has(markKey(part.plan, part.number));
    return {
      part,
      month: part.month,
      value: new Decimal(part.amount),
      paid,
      suggested: !paid && part.covered,
      outside: !!part.outside,
    };
  });
  const parts = all.filter((item) => !item.outside);
  const away = all.filter((item) => item.outside);

  const plansOf = (list: typeof all) => {
    const groups = new Map<string, typeof all>();
    for (const item of list) {
      const list = groups.get(item.part.plan);
      if (list) list.push(item);
      else groups.set(item.part.plan, [item]);
    }
    const plans = [...groups].flatMap(([key, items]): InstallmentPlan[] => {
      const open = items
        .filter((item) => !item.paid)
        .sort(
          (a, b) =>
            a.part.number - b.part.number || a.month.localeCompare(b.month),
        );
      // Toda antecipada: a compra já está quitada.
      if (!open.length) return [];
      const first = open[0]!;
      return [
        {
          id: key,
          description: first.part.description,
          account: first.part.account,
          category: first.part.category,
          amount: first.value.toFixed(2),
          next: first.part.number,
          of: first.part.of,
          remaining: open.length,
          remainingTotal: sum(open.map((item) => item.value)).toFixed(2),
          lastMonth: open.at(-1)!.month,
        },
      ];
    });
    // Quem acaba por último primeiro; empate, o maior que falta.
    return plans.sort(
      (a, b) =>
        b.lastMonth.localeCompare(a.lastMonth) ||
        new Decimal(b.remainingTotal).comparedTo(a.remainingTotal),
    );
  };
  const view = ({
    part,
    value,
    paid,
    suggested,
    outside,
  }: (typeof all)[number]) => ({
    plan: part.plan,
    description: part.description,
    account: part.account,
    number: part.number,
    of: part.of,
    amount: value.toFixed(2),
    paid,
    suggested,
    ...(outside && { outside: true }),
  });

  // Um cronograma por lista: as dele e, à parte, as fora das contas, cada
  // uma com os próprios meses.
  const monthsOf = (list: typeof all): InstallmentMonth[] =>
    [...new Set(list.map((part) => part.month))].sort().map((month) => {
      const own = list.filter((part) => part.month === month);
      return {
        month,
        total: sum(own.map((part) => part.value)).toFixed(2),
        paid: sum(
          own.filter((part) => part.paid).map((part) => part.value),
        ).toFixed(2),
        count: own.length,
        parts: own
          .sort(
            (a, b) =>
              Number(a.paid) - Number(b.paid) || b.value.comparedTo(a.value),
          )
          .map(view),
      };
    });
  return {
    months: monthsOf(parts),
    outsideMonths: monthsOf(away),
    plans: plansOf(parts),
    outsidePlans: plansOf(away),
    total: sum(
      parts.filter((part) => !part.paid).map((part) => part.value),
    ).toFixed(2),
    outsideTotal: sum(
      away.filter((part) => !part.paid).map((part) => part.value),
    ).toFixed(2),
  };
}

/** As faturas de Faturas e o cronograma, para a página e o card da home. */
export async function loadInstallmentSchedule(client: SupabaseClient): Promise<{
  schedule: InstallmentSchedule;
  parts: RawInstallmentPart[];
  marks: string[];
  cards: PaymentCard[];
  error: string | null;
}> {
  const [{ data, error }, marked] = await Promise.all([
    loadCardInvoiceInputs(client),
    client.from('installment_marks').select('plan, number'),
  ]);
  const today = saoDate(new Date());
  const parts = installmentParts(
    data
      ? buildCreditCardInvoices(
          data.entries,
          data.cards,
          data.cycles,
          today,
          data.payments,
          data.bills,
          data.limits,
        )
      : [],
    today,
  );
  const marks = (marked.data ?? []).map((row) =>
    markKey(String(row.plan), Number(row.number)),
  );
  return {
    schedule: scheduleFromParts(parts, new Set(marks)),
    parts,
    marks,
    cards: data?.cards ?? [],
    error: error ?? marked.error?.message ?? null,
  };
}
