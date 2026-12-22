import Decimal from 'decimal.js';
import type { DailyRate, PiggyBank } from './domain';
import { calculate, isoDate, makeCalendar, parseDate } from './finance';

/**
 * Só rendimento, nunca negativo: dia negativo é dinheiro que saiu sem
 * retirada registrada (a conciliação absorve). Conta zero.
 */
export function yieldOnly(
  earnings: { date: string; netAmount: Decimal.Value }[],
  start = '',
  end = '9999-12-31',
) {
  return earnings.reduce((sum, entry) => {
    if (entry.date < start || entry.date > end) return sum;
    const amount = new Decimal(entry.netAmount);
    return amount.gt(0) ? sum.plus(amount) : sum;
  }, new Decimal(0));
}

/**
 * O valor de agora. No dia em que a pessoa atualizou o saldo, vale o que ela
 * copiou do banco, ao centavo; nos outros, a estimativa do motor a partir do
 * último saldo informado.
 */
export function calculateRealized(
  bank: PiggyBank,
  rates: DailyRate[],
  asOf = new Date(),
  options: Parameters<typeof calculate>[3] = {},
) {
  const result = calculate(bank, rates, asOf, options);
  const snapshot = bank.snapshots.find(
    (row) => row.snapshot_date === isoDate(asOf),
  );
  if (!snapshot) return result;
  // Movimento registrado depois do saldo, no mesmo dia, não estava nele.
  const later = bank.transactions.some(
    (item) =>
      isoDate(new Date(item.occurred_at)) === isoDate(asOf) &&
      Date.parse(item.occurred_at) > Date.parse(snapshot.created_at) &&
      Date.parse(item.occurred_at) <= asOf.getTime(),
  );
  if (later) return result;
  const grossBalance = new Decimal(snapshot.gross_balance);
  const netBalance = new Decimal(snapshot.net_balance);
  // Sem a divisão do banco, a diferença fica no IR (o IOF some em 30 dias).
  const iof = new Decimal(snapshot.iof ?? 0);
  return {
    ...result,
    grossBalance,
    grossProfit: grossBalance.minus(result.principal),
    iof,
    incomeTax: Decimal.max(grossBalance.minus(netBalance).minus(iof), 0),
    netBalance,
  };
}

export function calculatePortfolio(
  banks: PiggyBank[],
  rates: DailyRate[],
  asOf = new Date(),
  options: Parameters<typeof calculate>[3] = {},
) {
  const results = banks.map((bank) => ({
    bank,
    result:
      options.mode === 'projection'
        ? calculate(bank, rates, asOf, options)
        : calculateRealized(bank, rates, asOf, options),
  }));
  const total = (
    key:
      | 'principal'
      | 'grossProfit'
      | 'iof'
      | 'incomeTax'
      | 'grossBalance'
      | 'netBalance',
  ) =>
    results.reduce((sum, { result }) => sum.plus(result[key]), new Decimal(0));
  return {
    results,
    principal: total('principal'),
    grossProfit: total('grossProfit'),
    iof: total('iof'),
    incomeTax: total('incomeTax'),
    grossBalance: total('grossBalance'),
    netBalance: total('netBalance'),
    lifetimeNetGain: results.reduce(
      (sum, { result }) => sum.plus(yieldOnly(result.earnings)),
      new Decimal(0),
    ),
    taxDetailsIncomplete: results.some(
      ({ result }) => result.taxDetailsIncomplete,
    ),
    taxesFromBank:
      results.length > 0 && results.every(({ result }) => result.taxesFromBank),
    grossBalanceKnown: results.every(
      ({ result }) => !result.taxDetailsIncomplete || result.reconciled,
    ),
    confirmedCreditCount: results.reduce(
      (sum, { result }) => sum + result.confirmedCreditCount,
      0,
    ),
    calibrationApplied: results.some(({ result }) => result.calibrationApplied),
    reconciled: results.some(({ result }) => result.reconciled),
  };
}

export function portfolioEarnings(
  portfolio: ReturnType<typeof calculatePortfolio>,
  start = '',
  end = '9999-12-31',
) {
  return portfolio.results.reduce(
    (sum, { result }) => sum.plus(yieldOnly(result.earnings, start, end)),
    new Decimal(0),
  );
}

export function buildPortfolioSeries(
  banks: PiggyBank[],
  rates: DailyRate[],
  now = new Date(),
  options: Parameters<typeof calculate>[3] = {},
) {
  const calendar = makeCalendar(rates);
  const anchor = parseDate(isoDate(now));
  const skeleton = [
    ...Array.from({ length: 6 }, (_, index) => {
      const date = calendar.move(anchor, index - 6);
      return { date, projected: false };
    }),
    { date: anchor, projected: false },
    ...Array.from({ length: 7 }, (_, index) => ({
      date: calendar.move(anchor, index + 1),
      projected: true,
    })),
  ];
  // One replay per vault builds every chart point.
  const projection = calculatePortfolio(banks, rates, skeleton[13].date, {
    ...options,
    now,
    mode: 'projection',
  });
  const ledgers = projection.results.map(
    ({ result }) =>
      new Map(result.dailyBalances.map((balance) => [balance.date, balance])),
  );
  const netOf = (index: number, date: string) =>
    new Decimal(ledgers[index].get(date)?.netBalance ?? 0);
  const grossOf = (index: number, date: string) =>
    new Decimal(ledgers[index].get(date)?.grossBalance ?? 0);
  const points = skeleton.map((point, index) => {
    const date = isoDate(point.date);
    const intervalStart =
      point.projected && index > 0
        ? new Date(skeleton[index - 1].date.getTime() + 86400000)
        : point.date;
    // Aporte e retirada nunca entram no rendimento; as datas futuras levam o
    // fim de semana e os feriados que ficaram no meio.
    const dailyNetGain = projection.results.reduce(
      (sum, { result }) =>
        sum.plus(yieldOnly(result.earnings, isoDate(intervalStart), date)),
      new Decimal(0),
    );
    return {
      ...point,
      taxDetailsIncomplete: ledgers.some(
        (ledger) => ledger.get(date)?.taxDetailsIncomplete,
      ),
      value: projection.results.reduce(
        (sum, _, bankIndex) => sum.plus(netOf(bankIndex, date)),
        new Decimal(0),
      ),
      grossValue: projection.results.reduce(
        (sum, _, bankIndex) => sum.plus(grossOf(bankIndex, date)),
        new Decimal(0),
      ),
      dailyNetGain,
    };
  });
  return {
    points,
    calibrationApplied: projection.calibrationApplied,
    projectedTotal: points[13].value,
    projectedGrossTotal: points[13].grossValue,
    projectedGain: points
      .slice(7)
      .reduce((sum, point) => sum.plus(point.dailyNetGain), new Decimal(0)),
    dailyGain: points[7].dailyNetGain,
  };
}
