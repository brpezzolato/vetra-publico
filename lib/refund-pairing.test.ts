import { describe, expect, it } from 'vitest';
import {
  collapseRefundedInstallments,
  refundedPurchases,
  refundPairs,
  type PairableEntry,
} from './refund-pairing';

const entry = (over: Partial<PairableEntry>): PairableEntry => ({
  id: 'x',
  entry_type: 'expense',
  amount: 21.72,
  category: 'Transporte',
  description: 'Uber',
  occurred_at: '2026-11-27T21:17:24.124Z',
  excluded_from_totals: false,
  installment_group_id: null,
  ...over,
});

const refund = (over: Partial<PairableEntry> = {}) =>
  entry({
    id: 'r',
    entry_type: 'income',
    category: 'Estorno',
    description: 'Estorno de Uber - NuPay',
    // Nubank data o estorno à meia-noite, antes da hora da compra.
    occurred_at: '2026-11-27T00:00:00.001Z',
    ...over,
  });

describe('refundPairs', () => {
  it('pareia o estorno com a compra que ele cita (Uber NuPay, 27/11/2026)', () => {
    const marks = refundPairs([
      entry({ id: 'uber', occurred_at: '2026-11-27T21:17:24Z' }),
      entry({ id: 'outra', amount: 12.97 }),
      refund(),
    ]);
    expect(marks.sort()).toEqual(['r', 'uber']);
  });

  it('não pareia valor diferente; parcela só como parcelamento inteiro', () => {
    expect(refundPairs([entry({ id: 'a', amount: 21.7 }), refund()])).toEqual(
      [],
    );
    // Estorno do valor de uma parcela leva o grupo (o Nubank cancela tudo).
    expect(
      refundPairs([
        entry({ id: 'a', installment_group_id: 'g' }),
        entry({
          id: 'b',
          installment_group_id: 'g',
          occurred_at: '2026-12-27T21:17:24Z',
        }),
        refund(),
      ]).sort(),
    ).toEqual(['a', 'b', 'r']);
  });

  it('sem o nome, só pareia compra única de até 7 dias', () => {
    const nameless = refund({
      description: 'Estorno',
    });
    expect(refundPairs([entry({ id: 'a' }), nameless]).sort()).toEqual([
      'a',
      'r',
    ]);
    expect(
      refundPairs([entry({ id: 'a' }), entry({ id: 'b' }), nameless]),
    ).toEqual([]);
    expect(
      refundPairs([
        entry({ id: 'a', occurred_at: '2026-11-10T12:00:00Z' }),
        nameless,
      ]),
    ).toEqual([]);
  });

  it('estorno já pareado fica com a compra dele e não reabre', () => {
    expect(
      refundPairs([entry({ id: 'a' }), refund({ excluded_from_totals: true })]),
    ).toEqual([]);
    // O segundo estorno pega a segunda compra, não a do primeiro.
    expect(
      refundPairs([
        entry({ id: 'a', excluded_from_totals: true }),
        entry({ id: 'b', occurred_at: '2026-11-26T10:00:00Z' }),
        refund({ id: 'r1', excluded_from_totals: true }),
        refund({ id: 'r2' }),
      ]).sort(),
    ).toEqual(['b', 'r2']);
  });

  it('compra cancelada à mão (fora das contas) leva o estorno junto', () => {
    expect(
      refundPairs([
        entry({ id: 'a', amount: 2216.1, excluded_from_totals: true }),
        refund({ amount: 2216.1 }),
      ]),
    ).toEqual(['r']);
  });

  it('estorno do total de uma parcelada leva todas as parcelas', () => {
    const parcel = (n: number, month: string) =>
      entry({
        id: `p${n}`,
        amount: 219.9,
        description: 'Mercado Livre',
        occurred_at: `${month}T17:16:00Z`,
        installment_group_id: 'g',
        installment_purchase_total: 2199,
        excluded_from_totals: n === 1,
      });
    const marks = refundPairs([
      parcel(1, '2026-11-27'),
      parcel(2, '2026-12-29'),
      refund({
        amount: 2199,
        description: 'Estorno de Mercado Livre',
        occurred_at: '2026-12-02T00:00:00.001Z',
      }),
    ]);
    expect(marks.sort()).toEqual(['p2', 'r']);
  });

  it('extrato: compra estornada (par fora das contas) aparece cancelada', () => {
    const rows = [
      { ...entry({ id: 'uber', excluded_from_totals: true }), account: 'Nu' },
      { ...refund({ excluded_from_totals: true }), account: 'Nu' },
      // Mesmo valor noutro cartão: não é desse estorno.
      { ...entry({ id: 'outro' }), account: 'Itaú' },
    ];
    expect([...refundedPurchases(rows)]).toEqual(['uber']);
    // Usuário trouxe a compra de volta: não diz "cancelada".
    rows[0] = { ...rows[0], excluded_from_totals: false };
    expect(refundedPurchases(rows).size).toBe(0);
  });

  it('parcelada estornada vira uma compra só, cancelada, na fatura do estorno', () => {
    const parcel = (n: number, month: string, due: string) => ({
      ...entry({
        id: `p${n}`,
        amount: 219.9,
        description: 'Mercado Livre',
        occurred_at: `${month}T17:16:00Z`,
        installment_group_id: 'g',
        installment_purchase_total: 2199,
        excluded_from_totals: true,
      }),
      account: 'Nu',
      installment_number: n,
      installment_total: 10,
      invoice_due_override: due,
    });
    const back = {
      ...refund({
        amount: 2199,
        description: 'Estorno de Mercado Livre',
        occurred_at: '2026-11-30T00:00:00.001Z',
        excluded_from_totals: true,
      }),
      account: 'Nu',
      installment_number: null,
      installment_total: null,
      invoice_due_override: '2026-12-07',
    };
    const out = collapseRefundedInstallments([
      parcel(2, '2026-12-29', '2027-02-10'),
      parcel(1, '2026-11-27', '2027-01-06'),
      back,
    ]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({
      id: 'p1',
      amount: 2199,
      installment_group_id: null,
      invoice_due_override: '2026-12-07',
    });
    expect([...refundedPurchases(out)]).toEqual(['p1']);
  });

  it('Nubank: estorno só da 1ª parcela, sem o nome, cancela o parcelamento', () => {
    const parcel = (n: number, month: string) => ({
      ...entry({
        id: `p${n}`,
        amount: 219.9,
        description: 'Mercado Livre',
        occurred_at: `${month}T17:16:00Z`,
        installment_group_id: 'g',
        installment_purchase_total: 2199,
        excluded_from_totals: true,
      }),
      account: 'Nu',
      installment_number: n,
      installment_total: 10,
      invoice_due_override: '2027-01-06',
    });
    const back = {
      ...refund({
        amount: 219.9,
        description: 'Estorno de compra',
        occurred_at: '2026-11-29T12:00:00Z',
      }),
      account: 'Nu',
      installment_number: null,
      installment_total: null,
      invoice_due_override: '2027-01-06',
    };
    const rows = [parcel(1, '2026-11-27'), parcel(2, '2026-12-29'), back];
    expect(refundPairs(rows)).toEqual(['r']);
    const paired = rows.map((row) => ({ ...row, excluded_from_totals: true }));
    expect(collapseRefundedInstallments(paired, 'total')[0]).toMatchObject({
      id: 'p1',
      amount: 439.8,
    });
    expect(collapseRefundedInstallments(paired)[0]).toMatchObject({
      amount: 219.9,
    });
    expect([...refundedPurchases(paired)].sort()).toEqual(['p1', 'p2']);
    // Estorno sem nome de parcelada antiga não pareia.
    expect(
      refundPairs([
        parcel(1, '2026-10-01'),
        { ...back, occurred_at: '2026-11-29T12:00:00Z' },
      ]),
    ).toEqual([]);
  });
});
