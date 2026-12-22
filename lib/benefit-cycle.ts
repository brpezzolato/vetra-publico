import Decimal from 'decimal.js';
import { RECHARGE_CATEGORY, type BenefitType } from './benefits';
import { countedAmount } from './entry-share';
import { saoDate } from './expense-insights';
import type { FinancialEntry } from './financial-tracker';
import type { PaymentCard } from './payment-cards';

/* O ciclo do benefício: de um depósito ao outro. Daqui saem o valor do dia, a
   previsão e o extrato por ciclo. Os saldos da mesma empresa ("Caju Refeição",
   "Caju Alimentação") dividem a data do próximo depósito. */

/** A empresa do benefício. Fora do acervo, cada um é a sua própria. */
export const benefitGroup = (card: Pick<PaymentCard, 'account' | 'bank_id'>) =>
  card.bank_id === 'other' ? `other:${card.account}` : card.bank_id;

export const isDeposit = (
  entry: Pick<FinancialEntry, 'entry_type' | 'category'>,
) => entry.entry_type === 'income' && entry.category === RECHARGE_CATEGORY;

const daysApart = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) /
      86_400_000,
  );

export const shiftDays = (day: string, days: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

type DepositEntry = Pick<
  FinancialEntry,
  'entry_type' | 'category' | 'occurred_at'
>;

/** Dias de depósito até hoje, sem repetir, em ordem. */
export const depositDays = (entries: DepositEntry[], today: string) =>
  [
    ...new Set(
      entries
        .filter(isDeposit)
        .map((entry) => saoDate(entry.occurred_at))
        .filter((day) => day <= today),
    ),
  ].sort();

/** Último depósito + mediana dos intervalos (30 dias se houver só um). `null`
 * se a data já passou: não promete o que não chegou. */
export function expectedDeposit(days: string[], today: string) {
  const last = days.at(-1);
  if (!last) return null;
  const gaps = days
    .slice(1)
    .map((day, index) => daysApart(days[index], day))
    .sort((a, b) => a - b);
  const expected = shiftDays(
    last,
    gaps[Math.floor((gaps.length - 1) / 2)] ?? 30,
  );
  return expected > today ? expected : null;
}

/** Preferência (`user_preferences`) com a data escolhida à mão por empresa. */
export const DEPOSIT_PREF = 'benefit_deposits';

/** `after` é o último depósito quando a pessoa escolheu: chegou outro, a
 * escolha perde a validade e volta a sugestão. */
export type DepositChoice = { day: string; after: string };
export type DepositChoices = Record<string, DepositChoice>;

export function activeChoice(
  days: string[],
  today: string,
  choice: DepositChoice | null | undefined,
) {
  if (!choice?.day || choice.day <= today) return null;
  return choice.after === (days.at(-1) ?? '') ? choice.day : null;
}

/** Janela sem depósito previsto: 30 dias desde o último depósito ou leitura. */
export const CYCLE_DAYS = 30;
/** Com menos dias a média seria um gasto só. */
const FORECAST_MIN_DAYS = 3;

export type BenefitDay = {
  /** (saldo + gasto de hoje) ÷ dias até a véspera do próximo depósito. */
  allowance: number;
  spent: number;
  /** O que ainda dá hoje (nunca negativo). */
  left: number;
  over: boolean;
  /** Último dia coberto. */
  until: string;
  /** Dias contando hoje (≥ 1). */
  days: number;
};

/** "Hoje dá para gastar" de um saldo. `entries` só dele. O gasto de hoje volta
 * ao saldo, para o valor não encolher a cada compra. */
export function benefitDay({
  balance,
  entries,
  openedOn,
  nextDeposit,
  today,
}: {
  balance: Decimal.Value;
  entries: FinancialEntry[];
  /** Dia em que o saldo foi informado. */
  openedOn: string | null;
  nextDeposit: string | null;
  today: string;
}): BenefitDay {
  const spent = entries
    .filter(
      (entry) =>
        entry.entry_type === 'expense' &&
        !entry.excluded_from_daily &&
        saoDate(entry.occurred_at) === today,
    )
    .reduce((sum, entry) => sum.plus(countedAmount(entry)), new Decimal(0));
  const anchor = [openedOn, depositDays(entries, today).at(-1)]
    .filter((day): day is string => !!day)
    .sort()
    .at(-1);
  const left = nextDeposit
    ? daysApart(today, nextDeposit)
    : anchor
      ? CYCLE_DAYS - daysApart(anchor, today)
      : CYCLE_DAYS;
  // Janela vencida sem depósito novo: começa outra.
  const days = left > 0 ? left : CYCLE_DAYS;
  const allowance = Decimal.max(new Decimal(balance).plus(spent), 0)
    .div(days)
    .toDecimalPlaces(2, Decimal.ROUND_DOWN);
  return {
    allowance: allowance.toNumber(),
    spent: spent.toDecimalPlaces(2).toNumber(),
    left: Decimal.max(allowance.minus(spent), 0).toDecimalPlaces(2).toNumber(),
    over: spent.gt(allowance),
    until: shiftDays(today, days - 1),
    days,
  };
}

export type BenefitForecast = {
  /** Média por dia desde o depósito que abriu o ciclo. */
  perDay: number;
  /** O dia em que, nesse ritmo, o saldo chega a zero. */
  runsOutOn: string;
  nextDeposit: string | null;
  lasts: boolean;
  /** O que deve sobrar no dia do depósito, quando aguenta. */
  leftover: number | null;
};

/** `null` sem depósito, com ciclo curto ou sem gasto. `entries` só do saldo. */
export function benefitForecast(
  balance: Decimal.Value,
  entries: FinancialEntry[],
  today: string,
  nextDeposit: string | null,
): BenefitForecast | null {
  const start = depositDays(entries, today).at(-1);
  if (!start) return null;
  const elapsed = daysApart(start, today) + 1;
  if (elapsed < FORECAST_MIN_DAYS) return null;
  const spent = entries
    .filter((entry) => {
      const day = saoDate(entry.occurred_at);
      return entry.entry_type === 'expense' && day >= start && day <= today;
    })
    .reduce(
      (sum, entry) => sum.plus(entry.full_amount ?? entry.amount),
      new Decimal(0),
    );
  if (spent.lte(0)) return null;
  const rate = spent.div(elapsed);
  const current = Decimal.max(0, balance);
  // Teto: um gasto de centavos jogaria a data para séculos à frente.
  const runsOutOn = shiftDays(
    today,
    Decimal.min(current.div(rate).floor(), 3650).toNumber(),
  );
  const lasts = nextDeposit !== null && runsOutOn >= nextDeposit;
  return {
    perDay: rate.toDecimalPlaces(2).toNumber(),
    runsOutOn,
    nextDeposit,
    lasts,
    leftover: lasts
      ? current
          .minus(rate.times(daysApart(today, nextDeposit)))
          .toDecimalPlaces(2)
          .toNumber()
      : null,
  };
}

export type BenefitCycle = {
  /** Dia do depósito que abriu; vazio se nunca houve depósito. */
  start: string;
  /** Dia do depósito seguinte (exclusivo); `null` no ciclo aberto. */
  next: string | null;
  entries: FinancialEntry[];
};

const FOOD = new Set<BenefitType>(['refeicao', 'alimentacao']);

/**
 * Extrato da empresa em ciclos, do mais novo ao mais velho. Quem abre o ciclo é
 * o depósito de comida: o do transporte costuma cair em outro dia e partiria o
 * mês em dois. Sem depósito de comida, qualquer um abre. O mais antigo não tem
 * limite inferior, para nenhum lançamento sumir.
 */
export function benefitCycles(
  entries: FinancialEntry[],
  typeOf: (account: string) => BenefitType | null | undefined,
): BenefitCycle[] {
  const sorted = [...entries].sort(
    (a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at),
  );
  const deposits = sorted.filter(isDeposit);
  const food = deposits.filter((entry) => {
    const type = typeOf(entry.account);
    return !!type && FOOD.has(type);
  });
  const starts = [
    ...new Set(
      (food.length ? food : deposits).map((entry) =>
        saoDate(entry.occurred_at),
      ),
    ),
  ].sort((a, b) => b.localeCompare(a));
  if (!starts.length) return [{ start: '', next: null, entries: sorted }];
  return starts.map((start, index) => {
    const floor = index === starts.length - 1 ? '' : start;
    const next = index === 0 ? null : starts[index - 1];
    return {
      start,
      next,
      entries: sorted.filter((entry) => {
        const day = saoDate(entry.occurred_at);
        return day >= floor && (next === null || day < next);
      }),
    };
  });
}

/** Um saldo de benefício com tudo o que as telas mostram. */
export type BenefitBalance = {
  /** Nome da conta, como vai nos lançamentos. */
  key: string;
  bank: PaymentCard['bank_id'];
  type: BenefitType;
  balance: number;
  /** A empresa (`benefitGroup`). */
  group: string;
  today: BenefitDay;
  forecast: BenefitForecast | null;
  nextDeposit: string | null;
  /** O que o app espera pelo histórico, sem a escolha da pessoa. */
  suggestedDeposit: string | null;
  /** A data atual foi escolhida à mão? */
  chosen: boolean;
  /** Último depósito da empresa, ou vazio. */
  lastDeposit: string;
};

/** Monta os saldos. `entries`: todos os lançamentos dos benefícios. */
export function benefitBalances({
  benefits,
  entries,
  choices,
  today,
}: {
  benefits: { card: PaymentCard; balance: Decimal.Value }[];
  entries: FinancialEntry[];
  choices: DepositChoices | null | undefined;
  today: string;
}): BenefitBalance[] {
  return benefits.map(({ card, balance }) => {
    const group = benefitGroup(card);
    const family = new Set(
      benefits
        .filter((item) => benefitGroup(item.card) === group)
        .map((item) => item.card.account),
    );
    const days = depositDays(
      entries.filter((entry) => family.has(entry.account)),
      today,
    );
    const suggestedDeposit = expectedDeposit(days, today);
    const choice = activeChoice(days, today, choices?.[group]);
    const nextDeposit = choice ?? suggestedDeposit;
    const own = entries.filter((entry) => entry.account === card.account);
    return {
      key: card.account,
      bank: card.bank_id,
      type: card.benefit ?? 'outro',
      balance: new Decimal(balance).toNumber(),
      group,
      today: benefitDay({
        balance,
        entries: own,
        openedOn: card.opening_at ? saoDate(card.opening_at) : null,
        nextDeposit,
        today,
      }),
      forecast: benefitForecast(balance, own, today, nextDeposit),
      nextDeposit,
      suggestedDeposit,
      chosen: choice !== null,
      lastDeposit: days.at(-1) ?? '',
    };
  });
}
