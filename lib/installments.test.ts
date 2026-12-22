import { describe, expect, it } from 'vitest';
import type { CardInvoice, CreditCardInvoices } from './card-invoices';
import type { FinancialEntry } from './financial-tracker';
import { installmentSchedule, markKey } from './installments';

const part = (
  id: string,
  group: string,
  number: number,
  total: number,
  amount: string,
  extra: Partial<FinancialEntry> = {},
): FinancialEntry => ({
  id,
  user_id: 'u',
  entry_type: 'expense',
  amount,
  description: `Compra ${group}`,
  category: 'Compras',
  account: 'Nubank',
  occurred_at: '2026-11-10T15:00:00Z',
  source: 'manual',
  installment_group_id: group,
  installment_number: number,
  installment_total: total,
  created_at: '',
  updated_at: '',
  ...extra,
});

const invoice = (
  due: string,
  entries: FinancialEntry[],
  settled = false,
  paid = '0',
  balance = '1',
): CardInvoice =>
  ({
    due,
    closing: due,
    entries,
    settled,
    paid,
    balance,
  }) as unknown as CardInvoice;

const card = (account: string, invoices: CardInvoice[]) =>
  ({
    card: { account },
    cycle: {},
    current: invoices[0],
    invoices,
  }) as unknown as CreditCardInvoices;

describe('parcelamentos', () => {
  it('soma por mês da fatura, só das não quitadas daqui em diante', () => {
    const schedule = installmentSchedule(
      [
        card('Nubank', [
          // Paga: fica de fora.
          invoice('2026-12-08', [part('a1', 'A', 1, 3, '100')], true),
          invoice('2027-01-08', [
            part('a2', 'A', 2, 3, '100'),
            part('b1', 'B', 1, 2, '50'),
            // À vista não é parcela.
            part('x', 'X', 1, 1, '999'),
          ]),
          invoice('2027-02-08', [
            part('a3', 'A', 3, 3, '100', { projected: true }),
            part('b2', 'B', 2, 2, '50'),
          ]),
        ]),
        card('Itaú Crédito', [
          invoice('2027-01-10', [
            part('c3', 'C', 3, 4, '30', { account: 'Itaú Crédito' }),
          ]),
        ]),
      ],
      '2026-12-09',
    );
    expect(schedule.total).toBe('330.00');
    expect(schedule.months.map((month) => [month.month, month.total])).toEqual([
      ['2027-01', '180.00'],
      ['2027-02', '150.00'],
    ]);
    expect(schedule.months[0]!.parts.map((item) => item.amount)).toEqual([
      '100.00',
      '50.00',
      '30.00',
    ]);
    const a = schedule.plans.find((plan) => plan.description === 'Compra A')!;
    expect(a).toMatchObject({
      next: 2,
      of: 3,
      remaining: 2,
      amount: '100.00',
      remainingTotal: '200.00',
      lastMonth: '2027-02',
    });
  });

  it('conta só a parte do usuário e ignora o que está fora das contas', () => {
    const schedule = installmentSchedule(
      [
        card('Nubank', [
          invoice('2027-01-08', [
            part('d1', 'D', 1, 2, '200', { split_share: '80' }),
            part('e1', 'E', 1, 2, '70', { excluded_from_totals: true }),
          ]),
        ]),
      ],
      '2026-12-09',
    );
    expect(schedule.total).toBe('80.00');
    expect(schedule.plans).toHaveLength(1);
  });

  it('pagamento antecipado só sugere; pago é o que ele marca', () => {
    const cardsOf = () => [
      card('PicPay Gold', [
        // Janeiro: R$ 67,50 antecipados, o valor da 2/6.
        invoice(
          '2027-01-05',
          [
            part('p2', 'P', 2, 6, '67.50', { account: 'PicPay Gold' }),
            part('q2', 'Q', 2, 2, '69.90', { account: 'PicPay Gold' }),
          ],
          false,
          '67.50',
          '69.90',
        ),
        invoice('2027-02-05', [
          part('p3', 'P', 3, 6, '67.50', { account: 'PicPay Gold' }),
        ]),
      ]),
    ];
    const suggested = installmentSchedule(cardsOf(), '2026-12-09');
    const p2 = suggested.months[0]!.parts.find(
      (item) => item.number === 2 && item.of === 6,
    )!;
    expect(p2).toMatchObject({ paid: false, suggested: true });
    expect(suggested.months[0]!.paid).toBe('0.00');
    expect(suggested.total).toBe('204.90');

    const marked = installmentSchedule(
      cardsOf(),
      '2026-12-09',
      new Set([markKey('PicPay Gold:P', 2)]),
    );
    const january = marked.months[0]!;
    expect(january.paid).toBe('67.50');
    expect(
      january.parts.find((item) => item.plan === 'PicPay Gold:P')!,
    ).toMatchObject({ paid: true, suggested: false });
    expect(marked.total).toBe('137.40');
    const plan = marked.plans.find((item) => item.id === 'PicPay Gold:P')!;
    expect(plan).toMatchObject({ next: 3, remaining: 1 });
  });

  it('todas marcadas: a compra sai da lista', () => {
    const schedule = installmentSchedule(
      [card('Nubank', [invoice('2027-01-08', [part('z1', 'Z', 1, 2, '40')])])],
      '2026-12-09',
      new Set([markKey('Nubank:Z', 1)]),
    );
    expect(schedule.total).toBe('0.00');
    expect(schedule.plans).toHaveLength(0);
    expect(schedule.months[0]!.paid).toBe('40.00');
  });
  it('fora das contas aparece à parte, com o valor cheio, sem somar', () => {
    const schedule = installmentSchedule(
      [
        card('Nubank', [
          invoice('2027-01-08', [
            part('a1', 'A', 1, 2, '50'),
            part('g1', 'G', 1, 2, '75.98', { excluded_from_totals: true }),
          ]),
        ]),
      ],
      '2026-12-09',
    );
    expect(schedule.total).toBe('50.00');
    expect(schedule.plans.map((plan) => plan.id)).toEqual(['Nubank:A']);
    expect(schedule.outsidePlans).toMatchObject([
      { id: 'Nubank:G', remainingTotal: '75.98' },
    ]);
    expect(schedule.months[0]).toMatchObject({ total: '50.00', count: 1 });
    expect(schedule.months[0]!.parts).toHaveLength(1);
    expect(schedule.outsideMonths[0]).toMatchObject({
      total: '75.98',
      count: 1,
    });
    expect(schedule.outsideMonths[0]!.parts[0]).toMatchObject({
      outside: true,
    });
    expect(schedule.outsideTotal).toBe('75.98');
  });
  it('fora das contas também se marca como paga e sai do total delas', () => {
    const invoices = [
      card('Nubank', [
        invoice('2027-01-08', [
          part('g1', 'G', 1, 2, '75.98', { excluded_from_totals: true }),
        ]),
        invoice('2027-02-08', [
          part('g2', 'G', 2, 2, '75.98', { excluded_from_totals: true }),
        ]),
      ]),
    ];
    const marked = installmentSchedule(
      invoices,
      '2026-12-09',
      new Set([markKey('Nubank:G', 1)]),
    );
    expect(marked.total).toBe('0.00');
    expect(marked.outsideTotal).toBe('75.98');
    // Os meses delas são só delas: o de janeiro, pago; o de fevereiro, não.
    expect(marked.months).toHaveLength(0);
    expect(marked.outsideMonths.map((month) => month.paid)).toEqual([
      '75.98',
      '0.00',
    ]);
    expect(marked.outsideMonths[0]!.parts[0]).toMatchObject({
      paid: true,
      outside: true,
    });
    expect(marked.outsidePlans).toMatchObject([{ next: 2, remaining: 1 }]);
  });
});
