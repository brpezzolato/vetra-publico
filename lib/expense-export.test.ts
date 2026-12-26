import { describe, expect, it } from 'vitest';
import {
  EXPORT_HEADER,
  expensesCsv,
  exportFileName,
  exportOrder,
  inDayRange,
  inMonthRange,
  periodRange,
} from './expense-export';
import type { FinancialEntry } from './financial-tracker';

const entry = (extra: Partial<FinancialEntry> = {}): FinancialEntry => ({
  id: 'e1',
  user_id: 'user',
  entry_type: 'expense',
  amount: '1234.5',
  description: 'Mercado',
  category: 'Alimentação',
  account: 'Nubank',
  // 23h30 em São Paulo do dia 05/12.
  occurred_at: '2026-12-06T02:30:00Z',
  source: 'manual',
  created_at: '2026-12-06T02:30:00Z',
  updated_at: '2026-12-06T02:30:00Z',
  ...extra,
});

const lines = (csv: string) => csv.replace(/^﻿/, '').trimEnd().split('\r\n');

describe('exportação dos gastos', () => {
  it('sai no formato do Excel brasileiro, na hora de São Paulo', () => {
    const csv = expensesCsv([entry()]);
    expect(csv.startsWith('﻿')).toBe(true);
    const [header, row] = lines(csv);
    expect(header).toBe(EXPORT_HEADER.join(';'));
    expect(row).toBe(
      '05/12/2026;23:30;Mercado;Alimentação;Nubank;1234,50;1234,50;;Dezembro de 2026;',
    );
  });

  it('parcela fica no mês da fatura, depois dos gastos do dia, e a prevista sai marcada', () => {
    const months: Record<string, string> = {
      julho: '2026-07',
      agosto: '2026-08',
      antiga: '2026-08',
      prevista: '2026-09',
    };
    const monthOf = (item: FinancialEntry) => months[item.id];
    const parcel = { installment_group_id: 'g', installment_total: 8 };
    const rows = exportOrder(
      [
        entry({ id: 'julho', occurred_at: '2026-07-31T15:00:00Z' }),
        // A data é de julho; a fatura, de agosto.
        entry({
          id: 'antiga',
          occurred_at: '2026-07-30T15:00:00Z',
          installment_number: 5,
          ...parcel,
        }),
        entry({ id: 'agosto', occurred_at: '2026-08-02T15:00:00Z' }),
        entry({
          id: 'prevista',
          occurred_at: '2026-08-30T15:00:00Z',
          installment_number: 6,
          projected: true,
          ...parcel,
        }),
      ],
      monthOf,
    );
    expect(rows.map((item) => item.id)).toEqual([
      'prevista',
      'agosto',
      'antiga',
      'julho',
    ]);
    const [, first, , old] = lines(expensesCsv(rows, new Set(), monthOf));
    expect(first).toContain(';Parcela 6/8, Prevista;Setembro de 2026;');
    expect(old).toContain('30/07/2026;');
    expect(old).toContain(';Parcela 5/8;Agosto de 2026;');
  });

  it('marca parcela, dividida, fora das contas e cancelada', () => {
    const csv = expensesCsv(
      [
        entry({
          installment_number: 2,
          installment_total: 10,
          split_share: '100.00',
          excluded_from_totals: true,
        }),
      ],
      new Set(['e1']),
    );
    const [, first] = lines(csv);
    expect(first).toContain(
      ';1234,50;100,00;Parcela 2/10, Dividida, Fora das contas, Cancelada;',
    );
  });

  it('protege ponto e vírgula, aspas e fórmulas', () => {
    const [, row] = lines(
      expensesCsv([entry({ description: '=1+1', notes: 'a; "b"' })]),
    );
    expect(row).toContain(";'=1+1;");
    expect(row.endsWith(';"a; ""b"""')).toBe(true);
  });

  it('põe os filtros no nome do arquivo', () => {
    expect(exportFileName('2026-12-09', [])).toBe(
      'vetra-gastos-2026-12-09.csv',
    );
    expect(
      exportFileName('2026-12-09', ['Fora das contas', 'Itaú Crédito', '']),
    ).toBe('vetra-gastos-2026-12-09-fora-das-contas-itau-credito.csv');
  });
});

describe('periodRange', () => {
  const today = '2026-12-21';
  it('mês, mês passado, 3 meses e ano', () => {
    expect(periodRange('month', today)).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(periodRange('last', today)).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(periodRange('quarter', today)).toEqual({
      from: '2026-10-01',
      to: '2026-12-31',
    });
    expect(periodRange('year', today)).toEqual({
      from: '2026-01-01',
      to: '2026-12-31',
    });
    expect(periodRange('last', '2027-01-05')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(periodRange('month', '2028-02-10').to).toBe('2028-02-29');
  });
  it('datas escolhidas, inclusive trocadas ou só de um lado', () => {
    expect(periodRange('custom', today, '2026-12-10', '2026-12-01')).toEqual({
      from: '2026-12-01',
      to: '2026-12-10',
    });
    expect(periodRange('custom', today, '2026-12-10', '')).toEqual({
      from: '2026-12-10',
      to: null,
    });
    expect(periodRange('all', today)).toEqual({ from: null, to: null });
  });
  it('dia e mês dentro do intervalo', () => {
    const range = { from: '2026-11-15', to: '2026-12-05' };
    expect(inDayRange('2026-11-15', range)).toBe(true);
    expect(inDayRange('2026-12-06', range)).toBe(false);
    expect(inMonthRange('2026-11', range)).toBe(true);
    expect(inMonthRange('2027-01', range)).toBe(false);
  });
});
