import { dateFormat } from '@/lib/intl-cache';
import Decimal from 'decimal.js';
import { countedAmount, fullAmount, isSplit, myShare } from './entry-share';
import { isInstallment } from './expense-insights';
import type { FinancialEntry } from './financial-tracker';

/* Exportação da tela de Gastos: a lista que está na tela, com os filtros
   aplicados. Aqui ficam o CSV, no formato do Excel brasileiro (";" entre
   colunas, vírgula decimal, BOM para os acentos), e o resumo que a planilha
   (expense-export-xlsx.ts) e o PDF (expense-export-pdf.ts) usam. */

export type ExportFormat = 'pdf' | 'xlsx' | 'csv';

const zone = 'America/Sao_Paulo';

const dateBR = dateFormat('pt-BR', {
  timeZone: zone,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const timeBR = dateFormat('pt-BR', {
  timeZone: zone,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Número com vírgula, sem separador de milhar: o Excel lê como número. */
const decimalBR = (value: { toFixed(digits: number): string }) =>
  value.toFixed(2).replace('.', ',');

/** Aspas quando precisa; aspas internas dobradas. Fórmula vira texto. */
function cell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;"\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function situation(entry: FinancialEntry, cancelled: Set<string>) {
  const tags: string[] = [];
  if (entry.installment_total && entry.installment_total > 1)
    tags.push(
      `Parcela ${entry.installment_number ?? '?'}/${entry.installment_total}`,
    );
  // Parcela de um mês que ainda não chegou (projectInstallments).
  if (entry.projected) tags.push('Prevista');
  if (isSplit(entry)) tags.push('Dividida');
  if (entry.excluded_from_totals) tags.push('Fora das contas');
  if (cancelled.has(entry.id)) tags.push('Cancelada');
  return tags.join(', ');
}

export const EXPORT_HEADER = [
  'Data',
  'Hora',
  'Descrição',
  'Categoria',
  'Meio de pagamento',
  'Valor',
  'Sua parte',
  'Situação',
  'Mês',
  'Observação',
];

/**
 * A ordem da tela: mês mais novo primeiro; dentro dele, os gastos do dia a dia
 * e depois as parcelas. A data da parcela pode ser de outro mês (30/07 na
 * fatura de agosto): só pela data, ela caía no meio de outro mês.
 */
export function exportOrder(
  entries: FinancialEntry[],
  monthOf: (entry: FinancialEntry) => string,
) {
  return entries
    .map((entry) => ({ entry, month: monthOf(entry) }))
    .sort(
      (a, b) =>
        b.month.localeCompare(a.month) ||
        Number(isInstallment(a.entry)) - Number(isInstallment(b.entry)) ||
        b.entry.occurred_at.localeCompare(a.entry.occurred_at),
    )
    .map(({ entry }) => entry);
}

/** CSV das compras, na ordem recebida. `cancelled`: ids estornados. */
export function expensesCsv(
  entries: FinancialEntry[],
  cancelled: Set<string> = new Set(),
  monthOf?: (entry: FinancialEntry) => string,
) {
  const rows = entries.map((entry) => {
    const when = new Date(entry.occurred_at);
    return [
      dateBR.format(when),
      timeBR.format(when),
      entry.description,
      entry.category,
      entry.account,
      decimalBR(fullAmount(entry)),
      decimalBR(myShare(entry)),
      situation(entry, cancelled),
      monthTitle(monthOf?.(entry) ?? dayISO.format(when).slice(0, 7)),
      entry.notes?.trim() ?? '',
    ]
      .map(cell)
      .join(';');
  });
  return `﻿${[EXPORT_HEADER.join(';'), ...rows].join('\r\n')}\r\n`;
}

export type ExportGroup = { label: string; total: Decimal; share: number };

export type ExportReport = {
  rows: {
    /** AAAA-MM-DD e HH:MM em São Paulo. */
    day: string;
    time: string;
    /** AAAA-MM do gasto: a parcela vale pelo mês da fatura, como na tela. */
    month: string;
    description: string;
    category: string;
    account: string;
    amount: Decimal;
    share: Decimal;
    /** Quanto pesa no total: zero se fora das contas. */
    counted: Decimal;
    situation: string;
    installment: boolean;
    notes: string;
  }[];
  /** O que soma nas contas; na lista só de "fora das contas", a soma dela. */
  total: Decimal;
  totalLabel: string;
  /** Fora das contas no meio de uma lista que soma (valor cheio, como na tela). */
  hidden: Decimal;
  /** Do maior ao menor. */
  byCategory: ExportGroup[];
  byAccount: ExportGroup[];
  /** Do mais novo ao mais antigo. */
  byMonth: ExportGroup[];
  /** Filtros em texto, prontos para o subtítulo. */
  filters: string;
  createdAt: string;
};

const dayISO = dateFormat('en-CA', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const monthBR = dateFormat('pt-BR', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
});

/** "Dezembro de 2026", de "2026-12". */
export function monthTitle(month: string) {
  const name = monthBR.format(new Date(`${month}-15T12:00:00Z`));
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Linhas, totais e grupos do arquivo. A soma é a mesma da tela. */
export function exportReport(
  entries: FinancialEntry[],
  {
    cancelled = new Set<string>(),
    monthOf,
    filters = [],
    now = new Date(),
  }: {
    cancelled?: Set<string>;
    monthOf?: (entry: FinancialEntry) => string;
    filters?: string[];
    now?: Date;
  } = {},
): ExportReport {
  const zero = new Decimal(0);
  // Lista só de "fora das contas": somar zero não diria nada.
  const onlyHidden =
    entries.length > 0 && entries.every((entry) => entry.excluded_from_totals);
  const rows = entries.map((entry) => {
    const when = new Date(entry.occurred_at);
    const day = dayISO.format(when);
    return {
      day,
      time: timeBR.format(when),
      month: monthOf?.(entry) ?? day.slice(0, 7),
      description: entry.description,
      category: entry.category,
      account: entry.account,
      amount: fullAmount(entry),
      share: myShare(entry),
      counted: onlyHidden ? fullAmount(entry) : countedAmount(entry),
      situation: situation(entry, cancelled),
      installment: isInstallment(entry),
      notes: entry.notes?.trim() ?? '',
    };
  });
  const total = rows.reduce((sum, row) => sum.plus(row.counted), zero);
  const group = (keyOf: (row: (typeof rows)[number]) => string) => {
    const totals = new Map<string, Decimal>();
    for (const row of rows)
      if (!row.counted.isZero())
        totals.set(
          keyOf(row),
          (totals.get(keyOf(row)) ?? zero).plus(row.counted),
        );
    return [...totals].map(([label, value]) => ({
      label,
      total: value,
      share: total.gt(0) ? value.div(total).toNumber() : 0,
    }));
  };
  const largest = (a: ExportGroup, b: ExportGroup) =>
    b.total.comparedTo(a.total);
  return {
    rows,
    total,
    totalLabel: onlyHidden ? 'Total fora das contas' : 'Total',
    hidden: onlyHidden
      ? zero
      : entries.reduce(
          (sum, entry) =>
            entry.excluded_from_totals ? sum.plus(fullAmount(entry)) : sum,
          zero,
        ),
    byCategory: group((row) => row.category).sort(largest),
    byAccount: group((row) => row.account).sort(largest),
    byMonth: group((row) => row.month)
      .sort((a, b) => b.label.localeCompare(a.label))
      .map((item) => ({ ...item, label: monthTitle(item.label) })),
    filters: filters.filter(Boolean).join(' · ') || 'Todos os gastos',
    createdAt: `${dateBR.format(now)} às ${timeBR.format(now)}`,
  };
}

/** Nome do arquivo: data de hoje e os filtros, sem acento nem espaço. */
export function exportFileName(
  today: string,
  filters: string[],
  format: ExportFormat = 'csv',
) {
  const slug = filters
    .filter(Boolean)
    .map((part) =>
      part
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
    )
    .filter(Boolean)
    .join('-');
  return `vetra-gastos-${today}${slug ? `-${slug}` : ''}.${format}`;
}

/* Filtros de período da tela de Gastos: servem para a lista e, por ela, para
   a exportação. Datas ISO (AAAA-MM-DD) no fuso de São Paulo. */

export type Period = 'all' | 'month' | 'last' | 'quarter' | 'year' | 'custom';

export const PERIODS: { value: Period; label: string }[] = [
  { value: 'all', label: 'Tudo' },
  { value: 'month', label: 'Este mês' },
  { value: 'last', label: 'Mês passado' },
  { value: 'quarter', label: 'Últimos 3 meses' },
  { value: 'year', label: 'Este ano' },
  { value: 'custom', label: 'Escolher datas' },
];

export type DayRange = { from: string | null; to: string | null };

const pad = (value: number) => String(value).padStart(2, '0');

/** Primeiro dia do mês `offset` meses antes do de `today`. */
function monthStart(today: string, offset = 0) {
  const date = new Date(
    Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - offset),
  );
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-01`;
}

/** Último dia do mês de `day`. */
function monthEnd(day: string) {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  return `${day.slice(0, 7)}-${pad(new Date(Date.UTC(year, month, 0)).getUTCDate())}`;
}

/** O intervalo de dias de um período; `null` = sem limite daquele lado. */
export function periodRange(
  period: Period,
  today: string,
  from = '',
  to = '',
): DayRange {
  switch (period) {
    case 'month':
      return { from: monthStart(today), to: monthEnd(today) };
    case 'last': {
      const start = monthStart(today, 1);
      return { from: start, to: monthEnd(start) };
    }
    case 'quarter':
      return { from: monthStart(today, 2), to: monthEnd(today) };
    case 'year':
      return {
        from: `${today.slice(0, 4)}-01-01`,
        to: `${today.slice(0, 4)}-12-31`,
      };
    case 'custom':
      // Datas trocadas (até antes de de) valem do mesmo jeito.
      return from && to && from > to
        ? { from: to, to: from }
        : { from: from || null, to: to || null };
    default:
      return { from: null, to: null };
  }
}

/** O dia cai no intervalo? */
export const inDayRange = (day: string, range: DayRange) =>
  (!range.from || day >= range.from) && (!range.to || day <= range.to);

/** O mês (AAAA-MM) encosta no intervalo? Para parcela, que vale pelo mês. */
export const inMonthRange = (month: string, range: DayRange) =>
  (!range.from || month >= range.from.slice(0, 7)) &&
  (!range.to || month <= range.to.slice(0, 7));

/** Rótulo do período para o nome do arquivo. */
export function periodLabel(period: Period, range: DayRange) {
  if (period === 'all') return '';
  if (period !== 'custom')
    return PERIODS.find((option) => option.value === period)?.label ?? '';
  return [range.from && `de ${range.from}`, range.to && `ate ${range.to}`]
    .filter(Boolean)
    .join(' ');
}

/** Período para o subtítulo do arquivo: "De 01/12/2026 até 15/12/2026". */
export function periodText(period: Period, range: DayRange) {
  if (period !== 'custom') return periodLabel(period, range);
  const br = (day: string) => day.split('-').reverse().join('/');
  const text = [
    range.from && `de ${br(range.from)}`,
    range.to && `até ${br(range.to)}`,
  ]
    .filter(Boolean)
    .join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
