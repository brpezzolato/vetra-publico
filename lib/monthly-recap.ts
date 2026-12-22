// Retrospectiva do mês em destaques (estilo "Wrapped"). Só o que sai dos
// lançamentos; o rendimento dos cofrinhos é somado na tela.
import Decimal from 'decimal.js';
import { saoDate } from './expense-insights';
import type { FinancialEntry } from './financial-tracker';
import { monthSummary } from './period-summary';

const daysInMonth = (month: string) => {
  const [year, index] = month.split('-').map(Number);
  return new Date(Date.UTC(year, index, 0)).getUTCDate();
};

export const shiftMonth = (month: string, by: number) => {
  const [year, index] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, index - 1 + by, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
};

/**
 * Parcela da 2ª em diante é dívida sendo paga: não é maior compra nem quebra
 * a sequência sem gastos. A 1ª vale pelo total.
 */
const isLaterInstallment = (entry: FinancialEntry) =>
  Boolean(entry.installment_group_id || entry.installment_total) &&
  (entry.installment_number ?? 1) > 1;

export type MonthlyRecap = {
  month: string;
  /** O mês ainda não acabou: os números são até hoje. */
  partial: boolean;
  spent: string;
  count: number;
  previous: {
    month: string;
    spent: string;
    deltaPercent: number | null;
  } | null;
  biggestPurchase: {
    description: string;
    category: string;
    day: string;
    amount: string;
    /** Parcelada: `amount` é o total da compra, e isto o número de parcelas. */
    installments: number | null;
  } | null;
  /** A categoria que mais cresceu em reais contra o mês anterior. */
  risingCategory: {
    name: string;
    total: string;
    previous: string;
    delta: string;
  } | null;
  topCategory: { name: string; total: string; share: number } | null;
  /** A loja onde mais se comprou, em número de vezes. */
  favoritePlace: { name: string; count: number; total: string } | null;
  /** A maior sequência de dias seguidos sem gasto novo. */
  noSpendStreak: { days: number; start: string; end: string } | null;
  noSpendDays: number;
};

export function monthlyRecap(
  entries: FinancialEntry[],
  month: string,
  now = new Date(),
): MonthlyRecap {
  const today = saoDate(now);
  const partial = today.slice(0, 7) === month;
  const summary = monthSummary(entries, month);
  const current = entries.filter(
    (entry) =>
      entry.entry_type === 'expense' &&
      saoDate(entry.occurred_at).startsWith(month),
  );

  let biggestPurchase: MonthlyRecap['biggestPurchase'] = null;
  for (const entry of current) {
    if (isLaterInstallment(entry)) continue;
    const installments =
      (entry.installment_total ?? 0) > 1 ? entry.installment_total! : null;
    const amount = new Decimal(
      installments && entry.installment_purchase_total
        ? entry.installment_purchase_total
        : installments
          ? new Decimal(entry.amount).times(installments)
          : entry.amount,
    );
    if (!biggestPurchase || amount.gt(biggestPurchase.amount))
      biggestPurchase = {
        description: entry.description,
        category: entry.category,
        day: saoDate(entry.occurred_at),
        amount: amount.toFixed(2),
        installments,
      };
  }

  const before = summary.previous
    ? monthSummary(entries, summary.previous.month)
    : null;
  const priorByName = new Map(
    (before?.byCategory ?? []).map((category) => [category.name, category]),
  );
  let risingCategory: MonthlyRecap['risingCategory'] = null;
  if (before)
    for (const category of summary.byCategory) {
      const previous = new Decimal(priorByName.get(category.name)?.total ?? 0);
      const delta = new Decimal(category.total).minus(previous);
      if (delta.gt(0) && (!risingCategory || delta.gt(risingCategory.delta)))
        risingCategory = {
          name: category.name,
          total: category.total,
          previous: previous.toFixed(2),
          delta: delta.toFixed(2),
        };
    }

  const visits = new Map<string, { count: number; total: Decimal }>();
  for (const entry of current) {
    if (isLaterInstallment(entry)) continue;
    const place = visits.get(entry.description) ?? {
      count: 0,
      total: new Decimal(0),
    };
    visits.set(entry.description, {
      count: place.count + 1,
      total: place.total.plus(entry.amount),
    });
  }
  const favorite = [...visits].sort(
    (a, b) => b[1].count - a[1].count || b[1].total.comparedTo(a[1].total),
  )[0];

  // Os dias contados vão até ontem no mês corrente: hoje ainda pode ter gasto.
  const lastDay = partial ? Number(today.slice(8)) - 1 : daysInMonth(month);
  const spendDays = new Set(
    current
      .filter((entry) => !isLaterInstallment(entry))
      .map((entry) => saoDate(entry.occurred_at)),
  );
  let noSpendStreak: MonthlyRecap['noSpendStreak'] = null;
  let noSpendDays = 0;
  let run = 0;
  for (let index = 1; index <= lastDay; index++) {
    const day = `${month}-${String(index).padStart(2, '0')}`;
    if (spendDays.has(day)) {
      run = 0;
      continue;
    }
    noSpendDays++;
    run++;
    if (!noSpendStreak || run > noSpendStreak.days)
      noSpendStreak = {
        days: run,
        start: `${month}-${String(index - run + 1).padStart(2, '0')}`,
        end: day,
      };
  }

  const top = summary.byCategory[0];
  return {
    month,
    partial,
    spent: summary.spent,
    count: current.length,
    previous: summary.previous
      ? {
          month: summary.previous.month,
          spent: summary.previous.spent,
          deltaPercent: summary.previous.deltaPercent,
        }
      : null,
    biggestPurchase,
    risingCategory,
    topCategory: top
      ? { name: top.name, total: top.total, share: top.share }
      : null,
    favoritePlace: favorite
      ? {
          name: favorite[0],
          count: favorite[1].count,
          total: favorite[1].total.toFixed(2),
        }
      : null,
    noSpendStreak,
    noSpendDays,
  };
}

/** O mês que a retrospectiva abre: o anterior, que já fechou. */
export const recapDefaultMonth = (now = new Date()) =>
  shiftMonth(saoDate(now).slice(0, 7), -1);

/** A home lembra da retrospectiva nos 3 primeiros dias do mês. */
export const recapIsFresh = (now = new Date()) =>
  Number(saoDate(now).slice(8)) <= 3;

/* ------------------------------------------------------------------------ */
/* Detalhes da retrospectiva (tela /retrospectiva).                          */
/* ------------------------------------------------------------------------ */

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;

const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

const purchaseTotal = (entry: FinancialEntry) => {
  const installments =
    (entry.installment_total ?? 0) > 1 ? entry.installment_total! : null;
  return {
    installments,
    amount: new Decimal(
      installments && entry.installment_purchase_total
        ? entry.installment_purchase_total
        : installments
          ? new Decimal(entry.amount).times(installments)
          : entry.amount,
    ),
  };
};

export type RecapDetails = {
  received: string;
  /** Entrou menos gastou: negativo quando o mês custou mais do que trouxe. */
  net: string;
  /** Média dos até 3 meses anteriores com lançamento. */
  average: {
    spent: string;
    months: number;
    deltaPercent: number | null;
  } | null;
  /** Gasto acumulado dia a dia (1..31): o mês e o anterior. */
  pace: {
    days: number;
    current: number[];
    previous: number[] | null;
    /** Mês em curso: quanto o anterior tinha gasto até o mesmo dia. */
    sameDayPrevious: string | null;
    sameDay: number;
  };
  /** Gasto por dia corrido (até ontem no mês em curso, ou o mês todo). */
  perDay: string;
  busiestDay: { day: string; total: string } | null;
  categories: {
    name: string;
    total: string;
    share: number;
    count: number;
    /** Variação em reais contra o mês anterior; null sem mês anterior. */
    delta: string | null;
  }[];
  biggestPurchases: {
    description: string;
    category: string;
    day: string;
    amount: string;
    installments: number | null;
  }[];
  places: { name: string; count: number; total: string }[];
  accounts: { name: string; total: string; share: number }[];
  /** Média de gasto em cada dia da semana (dom..sáb) e o mais caro. */
  weekdays: { label: string; average: string }[];
  weekend: { weekdayAverage: string; weekendAverage: string } | null;
  /** Compras parceladas feitas no mês: o que ainda vem pela frente. */
  newInstallments: {
    count: number;
    total: string;
    monthly: string;
    remaining: string;
    items: {
      description: string;
      installments: number;
      monthly: string;
      total: string;
    }[];
  };
  /** Cobranças de assinaturas no mês. */
  subscriptions: { count: number; total: string };
  /** Parcelas de compras antigas que caíram no mês. */
  oldInstallments: { count: number; total: string };
};

export function monthlyRecapDetails(
  entries: FinancialEntry[],
  month: string,
  now = new Date(),
): RecapDetails {
  const today = saoDate(now);
  const partial = today.slice(0, 7) === month;
  const summary = monthSummary(entries, month);
  const expensesOf = (target: string) =>
    entries.filter(
      (entry) =>
        entry.entry_type === 'expense' &&
        saoDate(entry.occurred_at).startsWith(target),
    );
  const current = expensesOf(month);

  // Média dos meses anteriores com lançamento (até 3, olhando até 12 atrás).
  const priorSpent: Decimal[] = [];
  for (let back = 1; back <= 12 && priorSpent.length < 3; back++) {
    const list = expensesOf(shiftMonth(month, -back));
    if (list.length)
      priorSpent.push(
        list.reduce((sum, entry) => sum.plus(entry.amount), new Decimal(0)),
      );
  }
  const averageSpent = priorSpent.length
    ? priorSpent
        .reduce((sum, value) => sum.plus(value), new Decimal(0))
        .div(priorSpent.length)
    : null;

  // Ritmo: acumulado por dia.
  const cumulative = (list: FinancialEntry[], target: string, upTo: number) => {
    const byDay = Array.from(
      { length: daysInMonth(target) },
      () => new Decimal(0),
    );
    for (const entry of list) {
      const index = Number(saoDate(entry.occurred_at).slice(8)) - 1;
      byDay[index] = byDay[index].plus(entry.amount);
    }
    let running = new Decimal(0);
    return byDay
      .slice(0, upTo)
      .map((value) => (running = running.plus(value)).toNumber());
  };
  const monthDays = daysInMonth(month);
  const todayNumber = Number(today.slice(8));
  const shownDays = partial ? todayNumber : monthDays;
  const previousMonth = shiftMonth(month, -1);
  const previousList = expensesOf(previousMonth);
  const previousPace = previousList.length
    ? cumulative(previousList, previousMonth, daysInMonth(previousMonth))
    : null;
  const sameDay = Math.min(shownDays, previousPace?.length ?? 0);

  // Dias corridos: no mês em curso, até ontem (hoje ainda pode ter gasto).
  const elapsed = partial ? Math.max(1, todayNumber - 1) : monthDays;
  const spentElapsed = current
    .filter((entry) => !partial || saoDate(entry.occurred_at) < today)
    .reduce((sum, entry) => sum.plus(entry.amount), new Decimal(0));

  // Categorias com a variação contra o mês anterior.
  const before = summary.previous
    ? monthSummary(entries, summary.previous.month)
    : null;
  const priorByName = new Map(
    (before?.byCategory ?? []).map((category) => [category.name, category]),
  );
  const categories = summary.byCategory.map((category) => ({
    name: category.name,
    total: category.total,
    share: category.share,
    count: category.count,
    delta: before
      ? new Decimal(category.total)
          .minus(priorByName.get(category.name)?.total ?? 0)
          .toFixed(2)
      : null,
  }));

  // Compras do mês (sem parcelas de compras antigas).
  const purchases = current.filter((entry) => !isLaterInstallment(entry));
  const biggestPurchases = purchases
    .map((entry) => {
      const { amount, installments } = purchaseTotal(entry);
      return {
        description: entry.description,
        category: entry.category,
        day: saoDate(entry.occurred_at),
        amount,
        installments,
      };
    })
    .sort((a, b) => b.amount.comparedTo(a.amount))
    .slice(0, 5)
    .map((item) => ({ ...item, amount: item.amount.toFixed(2) }));

  const visits = new Map<string, { count: number; total: Decimal }>();
  for (const entry of purchases) {
    const place = visits.get(entry.description) ?? {
      count: 0,
      total: new Decimal(0),
    };
    visits.set(entry.description, {
      count: place.count + 1,
      total: place.total.plus(entry.amount),
    });
  }
  const places = [...visits]
    .sort(
      (a, b) => b[1].total.comparedTo(a[1].total) || b[1].count - a[1].count,
    )
    .slice(0, 5)
    .map(([name, place]) => ({
      name,
      count: place.count,
      total: place.total.toFixed(2),
    }));

  // Dia da semana: média por ocorrência daquele dia no período contado.
  const weekdayTotals = WEEKDAYS.map(() => new Decimal(0));
  const weekdayCount = WEEKDAYS.map(() => 0);
  for (let index = 1; index <= elapsed; index++)
    weekdayCount[weekdayOf(`${month}-${String(index).padStart(2, '0')}`)]++;
  for (const entry of current) {
    const day = saoDate(entry.occurred_at);
    if (partial && day >= today) continue;
    weekdayTotals[weekdayOf(day)] = weekdayTotals[weekdayOf(day)].plus(
      entry.amount,
    );
  }
  const weekdays = WEEKDAYS.map((label, index) => ({
    label,
    average: weekdayCount[index]
      ? weekdayTotals[index].div(weekdayCount[index]).toFixed(2)
      : '0.00',
  }));
  const sumDays = (indexes: number[]) => ({
    total: indexes.reduce(
      (sum, i) => sum.plus(weekdayTotals[i]),
      new Decimal(0),
    ),
    count: indexes.reduce((sum, i) => sum + weekdayCount[i], 0),
  });
  const workdays = sumDays([1, 2, 3, 4, 5]);
  const weekendDays = sumDays([0, 6]);
  const weekend =
    workdays.count && weekendDays.count
      ? {
          weekdayAverage: workdays.total.div(workdays.count).toFixed(2),
          weekendAverage: weekendDays.total.div(weekendDays.count).toFixed(2),
        }
      : null;

  // Parcelados novos: 1ª parcela no mês.
  const fresh = current.filter(
    (entry) =>
      (entry.installment_total ?? 0) > 1 &&
      (entry.installment_number ?? 1) === 1,
  );
  const freshItems = fresh
    .map((entry) => {
      const { amount, installments } = purchaseTotal(entry);
      return {
        description: entry.description,
        installments: installments ?? 1,
        monthly: new Decimal(entry.amount),
        total: amount,
      };
    })
    .sort((a, b) => b.total.comparedTo(a.total));
  const freshTotal = freshItems.reduce(
    (sum, item) => sum.plus(item.total),
    new Decimal(0),
  );
  const freshMonthly = freshItems.reduce(
    (sum, item) => sum.plus(item.monthly),
    new Decimal(0),
  );

  const old = current.filter(isLaterInstallment);
  const subs = current.filter((entry) => entry.recurring_expense_id);
  const sumOf = (list: FinancialEntry[]) =>
    list
      .reduce((sum, entry) => sum.plus(entry.amount), new Decimal(0))
      .toFixed(2);

  return {
    received: summary.received,
    net: summary.net,
    average: averageSpent
      ? {
          spent: averageSpent.toFixed(2),
          months: priorSpent.length,
          deltaPercent: averageSpent.isZero()
            ? null
            : new Decimal(summary.spent)
                .minus(averageSpent)
                .div(averageSpent)
                .mul(100)
                .toDecimalPlaces(1)
                .toNumber(),
        }
      : null,
    pace: {
      days: monthDays,
      current: cumulative(current, month, shownDays),
      previous: previousPace,
      sameDayPrevious:
        partial && previousPace && sameDay
          ? new Decimal(previousPace[sameDay - 1]).toFixed(2)
          : null,
      sameDay,
    },
    perDay: spentElapsed.div(elapsed).toFixed(2),
    busiestDay: summary.busiestDay,
    categories,
    biggestPurchases,
    places,
    accounts: summary.byAccount.map(({ name, total, share }) => ({
      name,
      total,
      share,
    })),
    weekdays,
    weekend,
    newInstallments: {
      count: freshItems.length,
      total: freshTotal.toFixed(2),
      monthly: freshMonthly.toFixed(2),
      remaining: freshTotal.minus(freshMonthly).toFixed(2),
      items: freshItems.slice(0, 5).map((item) => ({
        description: item.description,
        installments: item.installments,
        monthly: item.monthly.toFixed(2),
        total: item.total.toFixed(2),
      })),
    },
    subscriptions: { count: subs.length, total: sumOf(subs) },
    oldInstallments: { count: old.length, total: sumOf(old) },
  };
}
