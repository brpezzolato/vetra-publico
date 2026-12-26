import { describe, expect, it } from 'vitest';
import type { CardCycle, RecurringExpense } from './expense-insights';
import type { FinancialEntry } from './financial-tracker';
import { incomeDays, monthCalendar } from './month-calendar';
import type { PaymentCard } from './payment-cards';

let counter = 0;
const entry = (
  occurred_at: string,
  amount: string,
  extra: Partial<FinancialEntry> = {},
): FinancialEntry => ({
  id: `entry-${counter++}`,
  user_id: 'user',
  entry_type: 'expense',
  amount,
  description: 'Compra',
  category: 'Outros',
  account: 'Nubank',
  occurred_at,
  source: 'manual',
  created_at: occurred_at,
  updated_at: occurred_at,
  ...extra,
});

const cards: PaymentCard[] = [
  {
    user_id: 'user',
    account: 'Nubank',
    bank_id: 'nubank',
    kind: 'credit',
    created_at: '',
    updated_at: '',
  },
];
const cycles: CardCycle[] = [
  {
    account: 'Nubank',
    kind: 'credit',
    closing_day: 1,
    due_day: 6,
    closing_offset_days: 7,
  },
];
const subscription = (
  merchant: string,
  account: string,
  next_date: string,
  extra: Partial<RecurringExpense> = {},
): RecurringExpense => ({
  id: merchant,
  merchant,
  account,
  amount: '20.00',
  next_date,
  billing_day: Number(next_date.slice(8)),
  active: true,
  paid_by_me: true,
  frequency: 'monthly',
  ...extra,
});

const build = (
  entries: FinancialEntry[],
  subscriptions: RecurringExpense[] = [],
) =>
  monthCalendar({
    month: '2026-10',
    today: '2026-10-02',
    entries,
    cards,
    cycles,
    payments: [],
    subscriptions,
  });
const on = (calendar: ReturnType<typeof build>, day: string) =>
  calendar.days.find((item) => item.day === day)!;

describe('calendário do mês', () => {
  it('marca o vencimento da fatura com o saldo a pagar', () => {
    const calendar = build([entry('2026-09-20T12:00:00Z', '100.00')]);
    const due = on(calendar, '2026-10-06');
    expect(due.events).toMatchObject([
      { kind: 'invoice', title: 'Fatura Nubank', amount: '100.00' },
    ]);
    expect(due.outflow).toBe('100.00');
    expect(calendar.heaviest).toEqual({ day: '2026-10-06', outflow: '100.00' });
  });

  it('assinatura no cartão aparece mas não pesa no dia; fora do cartão pesa', () => {
    const calendar = build(
      [],
      [
        subscription('Streaming', 'Nubank', '2026-10-15'),
        subscription('Academia', 'Pix', '2026-10-10', { amount: '99.90' }),
      ],
    );
    const streaming = on(calendar, '2026-10-15');
    expect(streaming.events[0]).toMatchObject({
      title: 'Streaming',
      weighs: false,
    });
    expect(streaming.outflow).toBe('0.00');
    expect(on(calendar, '2026-10-10').outflow).toBe('99.90');
  });

  it('projeta a assinatura mensal e ignora a anual fora do mês', () => {
    const calendar = monthCalendar({
      month: '2026-11',
      today: '2026-10-02',
      entries: [],
      cards,
      cycles,
      payments: [],
      subscriptions: [
        subscription('Mensal', 'Pix', '2026-10-31'),
        subscription('Anual', 'Pix', '2026-10-05', { frequency: 'yearly' }),
      ],
    });
    // 31/10 com dia de cobrança 31 cai em 30/11, o último dia do mês.
    expect(on(calendar, '2026-11-30').events[0]?.title).toBe('Mensal');
    expect(
      calendar.days.some((day) =>
        day.events.some((event) => event.title === 'Anual'),
      ),
    ).toBe(false);
  });

  it('soma o gasto real só dos dias que já passaram', () => {
    const calendar = build([
      entry('2026-10-01T15:00:00Z', '12.00'),
      entry('2026-10-01T18:00:00Z', '8.00'),
    ]);
    expect(on(calendar, '2026-10-01').spent).toBe('20.00');
    expect(on(calendar, '2026-10-03').spent).toBeNull();
  });

  it('mostra o dia em que a fatura foi paga e separa o pagamento antecipado', () => {
    const calendar = monthCalendar({
      month: '2026-10',
      today: '2026-10-05',
      entries: [],
      invoiceEntries: [entry('2026-09-20T15:00:00Z', '100.00')],
      cards,
      cycles,
      payments: [],
      subscriptions: [],
      bills: [
        {
          account: 'Nubank',
          due_date: '2026-10-06',
          closing_date: '2026-09-29',
          total: 100,
          minimum: null,
          paid: 130,
          payments: [
            { date: '2026-10-02', amount: 100 },
            { date: '2026-10-04', amount: 30 },
          ],
        },
      ],
    });
    const paid = on(calendar, '2026-10-02').events.find(
      (event) => event.kind === 'payment',
    )!;
    expect(paid.title).toBe('Pagamento da fatura Nubank');
    expect(paid.amount).toBe('100.00');
    expect(paid.weighs).toBe(true);
    const early = on(calendar, '2026-10-04').events.find(
      (event) => event.kind === 'payment',
    )!;
    expect(early.title).toBe('Pagamento antecipado Nubank');
    // Paga: o vencimento sai do calendário, fica só o dia do pagamento.
    expect(
      on(calendar, '2026-10-06').events.some(
        (event) => event.kind === 'invoice',
      ),
    ).toBe(false);
  });

  it('marca os feriados nacionais com o nome', () => {
    const calendar = build([]);
    const holiday = on(calendar, '2026-10-12').events.find(
      (event) => event.kind === 'holiday',
    )!;
    expect(holiday.title).toBe('Nossa Senhora Aparecida');
    expect(holiday.weighs).toBe(false);
    expect(holiday.amount).toBeNull();
  });

  it('prevê salário e adiantamento e mostra o valor real quando cai', () => {
    const calendar = build([
      entry('2026-09-30T13:00:00Z', '3000.00', {
        entry_type: 'income',
        category: 'Salário',
      }),
      entry('2026-10-15T13:00:00Z', '1200.00', {
        entry_type: 'income',
        category: 'Adiantamento',
      }),
    ]);
    const advance = on(calendar, '2026-10-15').events.find(
      (event) => event.kind === 'advance',
    )!;
    expect(advance).toMatchObject({
      title: 'Adiantamento',
      amount: '1200.00',
      settled: true,
      note: 'Recebido em 15/10',
    });
    // 31/10/2026 é sábado: o último dia útil é 30/10.
    const salary = on(calendar, '2026-10-30').events.find(
      (event) => event.kind === 'salary',
    )!;
    expect(salary).toMatchObject({
      title: 'Salário',
      amount: '3000.00',
      settled: false,
      estimated: true,
      weighs: false,
    });
  });
});

describe('salário recebido fora do dia previsto', () => {
  const salaryOf = (month: string, dates: string[]) =>
    monthCalendar({
      month,
      today: '2026-12-25',
      entries: dates.map((date) =>
        entry(date, '1200.00', { entry_type: 'income', category: 'Salário' }),
      ),
      cards,
      cycles,
      payments: [],
      subscriptions: [],
    }).days.flatMap((day) =>
      day.events.filter((event) => event.kind === 'salary'),
    );

  it('antecipado no Natal: aparece no dia em que caiu, sem outro previsto', () => {
    expect(salaryOf('2026-12', ['2026-12-23T12:00:00Z'])).toEqual([
      expect.objectContaining({
        day: '2026-12-23',
        amount: '1200.00',
        settled: true,
        estimated: false,
        note: 'Recebido em 23/12',
      }),
    ]);
  });

  it('o de um mês não vale para o seguinte', () => {
    expect(salaryOf('2026-12', ['2026-11-30T12:00:00Z'])).toEqual([
      expect.objectContaining({ day: '2026-12-31', settled: false }),
    ]);
  });

  it('caiu no dia 1º do mês seguinte: fica no dia previsto', () => {
    expect(salaryOf('2026-11', ['2026-12-01T12:00:00Z'])).toEqual([
      expect.objectContaining({
        day: '2026-11-30',
        settled: true,
        note: 'Recebido em 01/12',
      }),
    ]);
  });
});

describe('dias do salário e do adiantamento', () => {
  it('dia 15 no fim de semana vai para o dia útil anterior', () => {
    // 15/11/2026 é domingo e feriado; 14 é sábado.
    expect(
      incomeDays('2026-11', {
        salary: { enabled: true, day: 'last-business' },
        advance: { enabled: true, day: 15 },
      }),
    ).toEqual([
      { kind: 'advance', title: 'Adiantamento', day: '2026-11-13' },
      { kind: 'salary', title: 'Salário', day: '2026-11-30' },
    ]);
  });

  it('respeita o último dia corrido e o que foi desligado', () => {
    expect(
      incomeDays('2026-10', {
        salary: { enabled: true, day: 'last' },
        advance: { enabled: false, day: 15 },
      }),
    ).toEqual([{ kind: 'salary', title: 'Salário', day: '2026-10-31' }]);
  });
});

describe('lembretes próprios e tipos escondidos', () => {
  it('lembrete no último dia útil e tipo escondido fora do calendário', () => {
    const calendar = monthCalendar({
      month: '2026-10',
      today: '2026-10-02',
      entries: [],
      cards,
      cycles,
      payments: [],
      subscriptions: [subscription('Cinema', 'Pix', '2026-10-20')],
      custom: [
        {
          id: 'aluguel',
          label: 'Aluguel',
          icon: 'house',
          color: 'orange',
          day: 'last',
          businessBefore: true,
        },
      ],
      hidden: ['holiday', 'subscription'],
    });
    expect(on(calendar, '2026-10-30').events).toContainEqual(
      expect.objectContaining({ kind: 'custom', itemId: 'aluguel' }),
    );
    expect(on(calendar, '2026-10-12').events).toEqual([]);
    expect(on(calendar, '2026-10-20').events).toEqual([]);
    // Escondida, a assinatura fora do cartão também não pesa.
    expect(calendar.totalOutflow).toBe('0.00');
  });
});
