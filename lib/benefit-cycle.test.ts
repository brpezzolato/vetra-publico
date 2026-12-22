import { describe, expect, it } from 'vitest';
import {
  activeChoice,
  benefitBalances,
  benefitCycles,
  benefitDay,
  benefitForecast,
  expectedDeposit,
} from './benefit-cycle';
import type { BenefitType } from './benefits';
import {
  adjustAllowances,
  spentForAllowances,
  withBenefitsToday,
} from './daily-allowance';
import type { FinancialEntry } from './financial-tracker';
import { monthCalendar } from './month-calendar';
import type { PaymentCard } from './payment-cards';

let counter = 0;
const spend = (
  day: string,
  amount: number,
  extra: Partial<FinancialEntry> = {},
) =>
  ({
    id: `e${counter++}`,
    entry_type: 'expense',
    amount,
    description: 'Compra',
    category: 'Alimentação',
    account: 'Caju Refeição',
    occurred_at: `${day}T12:00:00-03:00`,
    ...extra,
  }) as FinancialEntry;
const deposit = (
  day: string,
  amount: number,
  extra: Partial<FinancialEntry> = {},
) =>
  spend(day, amount, {
    entry_type: 'income',
    category: 'Benefício',
    excluded_from_totals: true,
    ...extra,
  });
const card = (account: string, benefit: BenefitType, bank_id = 'caju') =>
  ({
    account,
    benefit,
    bank_id,
    kind: 'account',
    opening_balance: '0',
    opening_at: '2026-10-01T09:00:00-03:00',
  }) as PaymentCard;

describe('próximo depósito', () => {
  it('usa o intervalo de costume e não promete data passada', () => {
    expect(expectedDeposit(['2026-10-05'], '2026-10-10')).toBe('2026-11-04');
    expect(
      expectedDeposit(['2026-08-01', '2026-09-01', '2026-10-01'], '2026-10-10'),
    ).toBe('2026-10-31');
    expect(expectedDeposit(['2026-08-01'], '2026-10-10')).toBeNull();
    expect(expectedDeposit([], '2026-10-10')).toBeNull();
  });

  it('a data escolhida vale até chegar outro depósito', () => {
    const choice = { day: '2026-10-28', after: '2026-10-05' };
    expect(activeChoice(['2026-10-05'], '2026-10-10', choice)).toBe(
      '2026-10-28',
    );
    expect(
      activeChoice(['2026-10-05', '2026-10-09'], '2026-10-10', choice),
    ).toBeNull();
    expect(activeChoice(['2026-10-05'], '2026-10-28', choice)).toBeNull();
    // Sem nenhum depósito registrado também dá para escolher.
    expect(
      activeChoice([], '2026-10-10', { day: '2026-10-28', after: '' }),
    ).toBe('2026-10-28');
  });
});

describe('valor do dia do benefício', () => {
  it('reparte o saldo, mais o gasto de hoje, até a véspera do depósito', () => {
    expect(
      benefitDay({
        balance: 180,
        entries: [
          spend('2026-10-10', 20),
          spend('2026-10-10', 50, { excluded_from_daily: true }),
        ],
        openedOn: '2026-10-01',
        nextDeposit: '2026-10-20',
        today: '2026-10-10',
      }),
    ).toEqual({
      allowance: 20,
      spent: 20,
      left: 0,
      over: false,
      until: '2026-10-19',
      days: 10,
    });
  });

  it('sem depósito previsto, conta 30 dias desde o saldo informado', () => {
    const base = { balance: 200, entries: [], nextDeposit: null };
    expect(
      benefitDay({ ...base, openedOn: '2026-10-01', today: '2026-10-11' }).days,
    ).toBe(20);
    expect(
      benefitDay({ ...base, openedOn: '2026-08-01', today: '2026-10-11' }).days,
    ).toBe(30);
  });
});

describe('previsão', () => {
  const entries = [
    deposit('2026-10-01', 600),
    spend('2026-09-30', 500),
    spend('2026-10-05', 100),
    spend('2026-10-10', 100),
  ];
  it('diz quanto sobra ou quando acaba', () => {
    // 200 em 10 dias = 20 por dia.
    expect(
      benefitForecast(500, entries, '2026-10-10', '2026-10-31'),
    ).toMatchObject({ perDay: 20, lasts: true, leftover: 80 });
    expect(
      benefitForecast(100, entries, '2026-10-10', '2026-10-31'),
    ).toMatchObject({ lasts: false, runsOutOn: '2026-10-15', leftover: null });
  });
  it('não inventa sem base', () => {
    expect(benefitForecast(100, entries, '2026-10-02', null)).toBeNull();
    expect(
      benefitForecast(100, [deposit('2026-10-01', 9)], '2026-10-10', null),
    ).toBeNull();
  });
});

describe('ciclos do extrato', () => {
  const types: Record<string, BenefitType> = {
    'Caju Refeição': 'refeicao',
    'Caju Transporte': 'transporte',
  };
  const transport = { account: 'Caju Transporte' };
  it('o depósito de comida abre o ciclo; todo lançamento cai em um só', () => {
    const entries = [
      spend('2026-08-20', 5),
      deposit('2026-09-01', 600),
      deposit('2026-09-10', 100, transport),
      spend('2026-09-30', 9),
      deposit('2026-10-01', 600),
      spend('2026-10-02', 7, transport),
    ];
    const cycles = benefitCycles(entries, (name) => types[name]);
    expect(cycles.map((cycle) => [cycle.start, cycle.entries.length])).toEqual([
      ['2026-10-01', 2],
      ['2026-09-01', 4],
    ]);
  });
  it('só com transporte, o depósito dele abre', () => {
    const cycles = benefitCycles(
      [deposit('2026-09-10', 100, transport)],
      (name) => types[name],
    );
    expect(cycles[0].start).toBe('2026-09-10');
  });
});

describe('saldos por empresa', () => {
  it('os saldos da mesma empresa dividem a data do depósito; outra não', () => {
    const [food, transport, other] = benefitBalances({
      benefits: [
        { card: card('Caju Refeição', 'refeicao'), balance: 300 },
        { card: card('Caju Transporte', 'transporte'), balance: 100 },
        { card: card('TOP', 'transporte', 'top'), balance: 50 },
      ],
      entries: [deposit('2026-10-05', 600)],
      choices: { top: { day: '2026-10-15', after: '' } },
      today: '2026-10-10',
    });
    expect(food.nextDeposit).toBe('2026-11-04');
    expect(transport.nextDeposit).toBe('2026-11-04');
    expect(other).toMatchObject({ nextDeposit: '2026-10-15', chosen: true });
    expect(other.today.allowance).toBe(10);
  });
});

describe('benefício no valor do dia da home', () => {
  const today = '2026-10-14';
  it('ligar ou desligar muda só o valor de hoje', () => {
    const days = [
      { day: '2026-10-13', allowance: '50.00', benefit_allowance: '0' },
      { day: today, allowance: '60.00', benefit_allowance: '0' },
    ];
    const on = withBenefitsToday(days, today, 25);
    expect(on.changed).toEqual([
      { day: today, allowance: '85.00', benefit_allowance: '25.00' },
    ]);
    expect(on.allowances[0]).toBe(days[0]);
    const off = withBenefitsToday(on.allowances, today, 0);
    expect(off.allowances[1].allowance).toBe('60.00');
    expect(withBenefitsToday(on.allowances, today, 25).changed).toEqual([]);
  });

  it('o ajuste de compra atrasada mantém a parte do benefício', () => {
    const { adjusted } = adjustAllowances({
      today,
      room: 0,
      allowances: [
        { day: today, allowance: '85.00', benefit_allowance: '25.00' },
      ],
      spentByDay: {},
      subscriptions: [],
    });
    expect(adjusted[0].allowance).toBe('25.00');
  });

  it('a compra no benefício só pesa no dia em que ele contou', () => {
    const spent = spentForAllowances(
      [
        spend('2026-10-12', 30),
        spend('2026-10-13', 30),
        spend('2026-10-13', 5, { account: 'Nubank' }),
      ],
      [
        { day: '2026-10-12', allowance: 10 },
        { day: '2026-10-13', allowance: 40, benefit_allowance: 20 },
      ],
      new Set(['Caju Refeição']),
    );
    expect(spent['2026-10-12']).toBeUndefined();
    expect(spent['2026-10-13'].toNumber()).toBe(35);
  });
});

it('o calendário mostra o depósito feito e o próximo', () => {
  const calendar = monthCalendar({
    month: '2026-10',
    today: '2026-10-10',
    entries: [],
    cards: [],
    cycles: [],
    payments: [],
    subscriptions: [],
    benefits: {
      cards: [card('Caju Refeição', 'refeicao')],
      deposits: [deposit('2026-10-05', 600)],
      choices: { caju: { day: '2026-10-28', after: '2026-10-05' } },
    },
  });
  expect(
    calendar.days
      .flatMap((day) => day.events)
      .filter((event) => event.kind === 'benefit')
      .map((event) => [event.day, event.title, event.amount, event.settled]),
  ).toEqual([
    ['2026-10-05', 'Depósito Caju', '600.00', true],
    ['2026-10-28', 'Depósito Caju', null, false],
  ]);
});
