import { dateFormat } from '@/lib/intl-cache';
import { fullAmount, isSplit, myShare } from './entry-share';
import type { FinancialEntry } from './financial-tracker';

/* Exportação da tela de Gastos: a lista que está na tela, com os filtros
   aplicados, em CSV no formato do Excel brasileiro (";" entre colunas,
   vírgula decimal, BOM para os acentos). */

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

function situation(entry: FinancialEntry, cancelled: Set<string>) {
  const tags: string[] = [];
  if (entry.installment_total && entry.installment_total > 1)
    tags.push(
      `Parcela ${entry.installment_number ?? '?'}/${entry.installment_total}`,
    );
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
  'Observação',
];

/** CSV das compras, na ordem recebida. `cancelled`: ids estornados. */
export function expensesCsv(
  entries: FinancialEntry[],
  cancelled: Set<string> = new Set(),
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
      entry.notes?.trim() ?? '',
    ]
      .map(cell)
      .join(';');
  });
  return `﻿${[EXPORT_HEADER.join(';'), ...rows].join('\r\n')}\r\n`;
}

/** Nome do arquivo: data de hoje e os filtros, sem acento nem espaço. */
export function exportFileName(today: string, filters: string[]) {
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
  return `vetra-gastos-${today}${slug ? `-${slug}` : ''}.csv`;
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
