import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { exportFileName, exportReport, periodText } from './expense-export';
import { expensesPdf, pdfText } from './expense-export-pdf';
import { expensesXlsx } from './expense-export-xlsx';
import type { FinancialEntry } from './financial-tracker';

const entry = (extra: Partial<FinancialEntry> = {}): FinancialEntry => ({
  id: 'e1',
  user_id: 'user',
  entry_type: 'expense',
  amount: '100.10',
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

const mixed = [
  entry(),
  entry({ id: 'e2', category: 'Transporte', account: 'Itaú', amount: '50.20' }),
  entry({ id: 'e3', amount: '80.00', split_share: '20.00' }),
  entry({ id: 'e4', amount: '999.00', excluded_from_totals: true }),
];

const open = (bytes: Uint8Array) =>
  Object.fromEntries(
    Object.entries(unzipSync(bytes)).map(([name, data]) => [
      name,
      strFromU8(data),
    ]),
  );

describe('exportReport', () => {
  it('soma como a tela: a parte dividida conta, fora das contas não', () => {
    const report = exportReport(mixed);
    expect(report.total.toFixed(2)).toBe('170.30');
    expect(report.totalLabel).toBe('Total');
    expect(report.hidden.toFixed(2)).toBe('999.00');
    expect(
      report.byCategory.map((item) => [item.label, item.total.toFixed(2)]),
    ).toEqual([
      ['Alimentação', '120.10'],
      ['Transporte', '50.20'],
    ]);
    expect(
      report.byCategory.reduce((sum, item) => sum + item.share, 0),
    ).toBeCloseTo(1);
  });

  it('só fora das contas: soma o que está na lista', () => {
    const report = exportReport([mixed[3]]);
    expect(report.totalLabel).toBe('Total fora das contas');
    expect(report.total.toFixed(2)).toBe('999.00');
    expect(report.hidden.isZero()).toBe(true);
  });

  it('usa o mês da tela, não o da data', () => {
    const report = exportReport([entry()], { monthOf: () => '2026-11' });
    expect(report.byMonth[0].label).toBe('Novembro de 2026');
  });

  it('extensão e período', () => {
    expect(exportFileName('2026-12-22', ['Itaú'], 'xlsx')).toBe(
      'vetra-gastos-2026-12-22-itau.xlsx',
    );
    expect(periodText('custom', { from: '2026-12-01', to: null })).toBe(
      'De 01/12/2026',
    );
  });
});

describe('planilha', () => {
  it('grava data, hora e valor como número e o total como fórmula', () => {
    const files = open(expensesXlsx(exportReport(mixed)));
    const sheet = files['xl/worksheets/sheet1.xml'];
    // 05/12/2026 no calendário do Excel.
    expect(sheet).toMatch(/<c r="A4" s="\d+"><v>46361<\/v>/);
    expect(sheet).toMatch(/<c r="F4" s="\d+"><v>100.1<\/v>/);
    expect(sheet).toContain('<f>SUBTOTAL(109,G4:G7)</f><v>1169.3</v>');
    expect(sheet).toContain('<autoFilter ref="A3:J7"/>');
  });

  it('texto perigoso não vira XML nem fórmula', () => {
    const files = open(
      expensesXlsx(
        exportReport([entry({ description: '=1+1 <b> & "x"\u0001' })]),
      ),
    );
    expect(files['xl/sharedStrings.xml']).toContain(
      '=1+1 &lt;b&gt; &amp; &quot;x&quot;</t>',
    );
    expect(files['xl/worksheets/sheet1.xml']).not.toContain('<f>1+1');
  });
});

describe('parcelas nos arquivos', () => {
  const report = exportReport(
    [
      entry(),
      entry({
        id: 'p5',
        description: 'Centauro',
        installment_number: 5,
        installment_total: 8,
        projected: true,
      }),
    ],
    { monthOf: () => '2026-08' },
  );

  it('na planilha, com a situação e o mês', () => {
    const texts = open(expensesXlsx(report))['xl/sharedStrings.xml'];
    for (const text of ['Centauro', 'Parcela 5/8, Prevista', 'Agosto de 2026'])
      expect(texts).toContain(`>${text}</t>`);
  });

  it('no PDF, sem quebrar, e somadas no total', () => {
    expect(report.rows.map((row) => row.installment)).toEqual([false, true]);
    expect(report.total.toFixed(2)).toBe('200.20');
    expect(expensesPdf(report).byteLength).toBeGreaterThan(1000);
  });
});

describe('PDF', () => {
  it('sai um PDF, mesmo com muitas linhas e emoji', () => {
    const many = Array.from({ length: 120 }, (_, index) =>
      entry({ id: `n${index}`, description: 'Padaria 🥖 — centro' }),
    );
    const bytes = new Uint8Array(expensesPdf(exportReport(many)));
    expect(strFromU8(bytes.slice(0, 5))).toBe('%PDF-');
    expect(pdfText('Padaria 🥖 — centro')).toBe('Padaria - centro');
  });
});
