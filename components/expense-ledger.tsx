'use client';

import { dateFormat } from '@/lib/intl-cache';
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from 'react';
import Decimal from 'decimal.js';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CreditCard,
  Download,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Layers,
  List,
  Plus,
  Search,
  Table2,
  Users,
  X,
  type LucideIcon,
  ChevronDown,
} from 'lucide-react';
import type { FinancialEntry } from '@/lib/financial-tracker';
import { createClient } from '@/lib/supabase/client';
import { loadFinancialEntries } from '@/lib/financial-entries-query';
import {
  collapseRefundedInstallments,
  refundedPurchases,
} from '@/lib/refund-pairing';
import {
  PAYMENT_METHOD_COLOUR,
  resolvePaymentMethod,
  sortPaymentCardsByUsage,
  type PaymentCard,
} from '@/lib/payment-cards';
import { countedAmount, fullAmount, isSplit } from '@/lib/entry-share';
import { isInstallment, saoDate, type CardCycle } from '@/lib/expense-insights';
import {
  invoiceSpendingMonth,
  projectedInstallmentsFor,
  projectedSourceId,
} from '@/lib/card-invoices';
import { useResumeRefresh } from '@/lib/use-resume-refresh';
import { subscribeManualRefresh } from '@/lib/manual-refresh';
import { cn } from '@/lib/utils';
import { AppHeader } from '@/components/app-header';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { NavigationBackButton } from '@/components/navigation-back-button';
import { ExpenseEntryDialog } from '@/components/expense-entry-dialog';
import { ExpenseDayList } from '@/components/expense-line';
import { EntryDetails } from '@/components/entry-details';
import { ExpenseAssistant } from '@/components/expense-assistant';
import { useCardName } from '@/components/card-name';
import { Private } from '@/components/private-value';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { PillSwitch } from '@/components/pill-switch';
import { money } from '@/lib/money';
import {
  expensesCsv,
  exportFileName,
  exportOrder,
  exportReport,
  inDayRange,
  inMonthRange,
  periodLabel,
  periodRange,
  periodText,
  PERIODS,
  type ExportFormat,
  type Period,
} from '@/lib/expense-export';
import { DateInput } from '@/components/date-input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useSettled } from '@/lib/screen-transition';

/* Extrato (/financeiro): o mês em destaque, busca, filtros por situação
   (parcelas, divididas, fora das contas) e por cartão, e os gastos por mês e
   dia. */

const monthKey = (value: Date | string = new Date()) =>
  dateFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date(value));

/** Dia do mês em São Paulo. */
const dayOfMonth = (value: Date | string) =>
  Number(
    dateFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
    }).format(new Date(value)),
  );

/** "outubro de 2026", de "2026-10". */
const monthName = (month: string) =>
  dateFormat('pt-BR', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${month}-15T12:00:00Z`));

/** "set", de "2026-09". */
const shortMonth = (month: string) =>
  dateFormat('pt-BR', { timeZone: 'UTC', month: 'short' })
    .format(new Date(`${month}-15T12:00:00Z`))
    .replace('.', '');

const previousMonth = (month: string) => {
  const date = new Date(`${month}-15T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 7);
};

/** Busca sem acento e sem caixa. */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const sum = (entries: FinancialEntry[]) =>
  entries.reduce(
    (total, entry) => total.plus(countedAmount(entry)),
    new Decimal(0),
  );

type Status = 'all' | 'installments' | 'split' | 'excluded';

const STATUSES: { value: Status; label: string; icon: LucideIcon }[] = [
  { value: 'all', label: 'Tudo', icon: List },
  { value: 'installments', label: 'Parcelas', icon: Layers },
  { value: 'split', label: 'Divididas', icon: Users },
  { value: 'excluded', label: 'Fora das contas', icon: EyeOff },
];

const EXPORTS: {
  format: ExportFormat;
  label: string;
  hint: string;
  icon: LucideIcon;
}[] = [
  {
    format: 'pdf',
    label: 'PDF',
    hint: 'Para ler, imprimir ou enviar',
    icon: FileText,
  },
  {
    format: 'xlsx',
    label: 'Planilha',
    hint: 'Excel, Numbers ou Google Planilhas',
    icon: FileSpreadsheet,
  },
  {
    format: 'csv',
    label: 'CSV',
    hint: 'Só os dados, para outro programa',
    icon: Table2,
  },
];

const MIME: Record<ExportFormat, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv;charset=utf-8',
};

// PDF e planilha só baixam quando o menu abre: não pesam na tela. E já ficam
// prontos para o toque, porque o iPhone só abre a folha de compartilhar logo
// depois dele.
const loadPdf = () => import('@/lib/expense-export-pdf');
const loadXlsx = () => import('@/lib/expense-export-xlsx');

export function ExpenseLedger({
  userId,
  initialEntries,
  initialCards,
  initialError,
  cycles,
  openEntryId,
}: {
  userId: string;
  initialEntries: FinancialEntry[];
  initialCards: PaymentCard[];
  initialError: string;
  /** Os ciclos de crédito, para pôr cada parcela no mês de gasto da fatura. */
  cycles: CardCycle[];
  /** Detalhe aberto ao chegar (`/financeiro?lancamento=<id>`). */
  openEntryId?: string;
}) {
  const cardName = useCardName();
  const supabase = useMemo(() => createClient(), []);
  const [entries, setEntries] = useState(initialEntries);
  const [cards, setCards] = useState(initialCards);
  const [error, setError] = useState(initialError);
  const [entryOpen, setEntryOpen] = useState(false);
  const [selected, setSelected] = useState<FinancialEntry | null>(
    () => initialEntries.find((entry) => entry.id === openEntryId) ?? null,
  );
  const [status, setStatus] = useState<Status>('all');
  // A lista segue o filtro em segundo plano: a pílula responde na hora.
  const listStatus = useDeferredValue(status);
  // `null` = todos os meios de pagamento.
  const [method, setMethod] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [query, setQuery] = useState('');
  // Período e categoria: recortam a lista e, com ela, a exportação.
  const [period, setPeriod] = useState<Period>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  // `null` = todas as categorias.
  const [category, setCategory] = useState<string | null>(null);

  const currentMonth = monthKey();
  const today = dayOfMonth(new Date());
  const now = new Date();

  // Parcelada estornada vira uma linha só; compra estornada, "cancelada".
  const shown = useMemo(
    () => collapseRefundedInstallments(entries, 'total'),
    [entries],
  );
  // Pelas linhas cruas: a agrupada mantém o id da 1ª parcela.
  const cancelled = useMemo(() => refundedPurchases(entries), [entries]);
  // A linha agrupada abre a parcela de verdade: salvar não grava o total nela.
  // A prevista abre a compra que a gerou.
  const openEntry = useCallback(
    (entry: FinancialEntry) =>
      setSelected(
        entries.find((row) => row.id === projectedSourceId(entry.id)) ?? entry,
      ),
    [entries],
  );
  const expenses = useMemo(
    () => shown.filter((entry) => entry.entry_type === 'expense'),
    [shown],
  );
  // Parcelas que faltam de uma compra lançada pela metade, como na fatura. Só na
  // lista: os totais do topo seguem o que foi lançado.
  const projected = useMemo(() => {
    const cancelledGroups = new Set(
      entries
        .filter((entry) => cancelled.has(entry.id))
        .map((entry) => entry.installment_group_id),
    );
    return projectedInstallmentsFor(entries, cycles).filter(
      (entry) => !cancelledGroups.has(entry.installment_group_id),
    );
  }, [entries, cycles, cancelled]);
  const listed = useMemo(
    () => [...expenses, ...projected],
    [expenses, projected],
  );
  const sortedCards = useMemo(
    () =>
      sortPaymentCardsByUsage(
        cards,
        expenses.map((entry) => entry.account),
      ),
    [cards, expenses],
  );

  // Parcela fica no mês de gasto da fatura da compra.
  const entryMonth = useCallback(
    (entry: FinancialEntry) =>
      isInstallment(entry) && entry.invoice_due_override
        ? invoiceSpendingMonth(
            entry.invoice_due_override,
            cycles.find((cycle) => cycle.account === entry.account),
          )
        : monthKey(entry.occurred_at),
    [cycles],
  );

  // O mês até hoje, e o mês passado até o mesmo dia, para comparar.
  const spentIn = (month: string, untilDay?: number) =>
    expenses.filter(
      (entry) =>
        monthKey(entry.occurred_at) === month &&
        new Date(entry.occurred_at) <= now &&
        (untilDay === undefined || dayOfMonth(entry.occurred_at) <= untilDay) &&
        (!method || entry.account === method),
    );
  const thisMonth = spentIn(currentMonth).filter(
    (entry) => !entry.excluded_from_totals,
  );
  const monthTotal = sum(thisMonth);
  const lastMonth = previousMonth(currentMonth);
  const lastTotal = sum(spentIn(lastMonth, today));
  const change = lastTotal.gt(0)
    ? monthTotal.minus(lastTotal).div(lastTotal).times(100).round().toNumber()
    : null;
  const biggest = thisMonth.reduce<FinancialEntry | null>(
    (best, entry) =>
      !best || countedAmount(entry).gt(countedAmount(best)) ? entry : best,
    null,
  );

  // Meios de pagamento do mês, do maior ao menor (inclui Pix e o que não é
  // cartão cadastrado). Não depende do filtro de meio.
  const byMethod = (() => {
    const totals = new Map<string, Decimal>();
    for (const entry of expenses)
      if (
        !entry.excluded_from_totals &&
        monthKey(entry.occurred_at) === currentMonth &&
        new Date(entry.occurred_at) <= new Date()
      )
        totals.set(
          entry.account,
          (totals.get(entry.account) ?? new Decimal(0)).plus(
            countedAmount(entry),
          ),
        );
    return [...totals].sort((a, b) => b[1].comparedTo(a[1]));
  })();
  const methodsTotal = byMethod.reduce(
    (total, [, value]) => total.plus(value),
    new Decimal(0),
  );
  // O filtro pode sobreviver ao meio; cai para todos.
  const activeMethod =
    method && byMethod.some(([account]) => account === method) ? method : null;

  const byStatus: Record<Status, FinancialEntry[]> = {
    // "Fora das contas" só aparece no filtro dela.
    all: listed.filter((entry) => !entry.excluded_from_totals),
    installments: listed.filter(
      (entry) => isInstallment(entry) && !entry.excluded_from_totals,
    ),
    split: listed.filter(
      (entry) => isSplit(entry) && !entry.excluded_from_totals,
    ),
    excluded: listed.filter((entry) => entry.excluded_from_totals),
  };

  // Categorias de tudo o que pode aparecer na lista, em ordem alfabética.
  const categories = [...new Set(listed.map((entry) => entry.category))].sort(
    (a, b) => a.localeCompare(b, 'pt-BR'),
  );
  // A categoria pode sumir (a última compra dela mudou): cai para todas.
  const activeCategory =
    category && categories.includes(category) ? category : null;
  const range = periodRange(period, saoDate(now), from, to);
  const ranged = !!range.from || !!range.to;
  // Parcela vale pelo mês da fatura, como na lista; o resto, pelo dia.
  const inPeriod = (entry: FinancialEntry) =>
    !ranged ||
    (isInstallment(entry) && entry.invoice_due_override
      ? inMonthRange(entryMonth(entry), range)
      : inDayRange(saoDate(entry.occurred_at), range));

  const needle = fold(useDeferredValue(query).trim());
  const visible = byStatus[listStatus]
    .filter((entry) => !activeMethod || entry.account === activeMethod)
    .filter((entry) => !activeCategory || entry.category === activeCategory)
    .filter(inPeriod)
    .filter(
      (entry) =>
        !needle ||
        fold(
          `${entry.description} ${entry.category} ${entry.account} ${cardName(entry.account)}`,
        ).includes(needle),
    )
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));

  const months = new Map<string, FinancialEntry[]>();
  for (const entry of visible) {
    const month = entryMonth(entry);
    {
      const list = months.get(month);
      if (list) list.push(entry);
      else months.set(month, [entry]);
    }
  }
  const byMonth = [...months].sort((a, b) => b[0].localeCompare(a[0]));
  // Depois do mês atual só há parcela prevista: vai para "Próximos meses",
  // do mais perto ao mais longe.
  const future = byMonth.filter(([month]) => month > currentMonth).reverse();
  const present = byMonth.filter(([month]) => month <= currentMonth);
  // Chegando pela barra de abas, só o mês de cima monta enquanto a tela
  // entra; o resto vem logo depois, fora da animação.
  const settled = useSettled();

  const reload = useCallback(async () => {
    const [entryResult, cardResult] = await Promise.all([
      loadFinancialEntries(supabase, { includeExcluded: true }),
      supabase.from('payment_cards').select('*').order('account'),
    ]);
    if (entryResult.error || cardResult.error)
      throw entryResult.error ?? cardResult.error;
    setEntries((entryResult.data ?? []) as FinancialEntry[]);
    setCards((cardResult.data ?? []) as PaymentCard[]);
  }, [supabase]);

  const refresh = useCallback(
    () =>
      reload()
        .then(() => setError(''))
        .catch(() => setError('Não foi possível atualizar. Tente novamente.')),
    [reload],
  );
  useResumeRefresh(refresh);
  // O que muda em outro lugar chega aqui na hora (lib/manual-refresh.ts).
  useEffect(() => subscribeManualRefresh(refresh), [refresh]);

  // Confirmação no EntryDetails; a falha sobe para o diálogo mostrar.
  async function deleteEntry(id: string) {
    const result = await supabase
      .from('financial_entries')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (result.error) throw new Error(result.error.message);
    setEntries((current) => current.filter((entry) => entry.id !== id));
    setSelected(null);
  }

  const filtered =
    status !== 'all' ||
    !!activeMethod ||
    !!needle ||
    !!activeCategory ||
    ranged;

  function clearFilters() {
    setStatus('all');
    setMethod(null);
    setQuery('');
    setPeriod('all');
    setFrom('');
    setTo('');
    setCategory(null);
  }

  // O arquivo leva a lista da tela, com as parcelas previstas (marcadas).
  const exported = visible;

  async function exportContent(format: ExportFormat, filters: string[]) {
    // O mês sai antes do apelido: ele acha o ciclo pela conta de verdade.
    const monthById = new Map(
      exported.map((entry) => [entry.id, entryMonth(entry)]),
    );
    const monthOf = (entry: FinancialEntry) => monthById.get(entry.id)!;
    const rows = exportOrder(exported, monthOf).map((entry) => ({
      ...entry,
      account: cardName(entry.account),
    }));
    if (format === 'csv') return expensesCsv(rows, cancelled, monthOf);
    const report = exportReport(rows, {
      cancelled,
      monthOf,
      filters,
    });
    return format === 'pdf'
      ? (await loadPdf()).expensesPdf(report)
      : (await loadXlsx()).expensesXlsx(report);
  }

  // Exporta a lista da tela (situação, meio, período, categoria e busca).
  async function exportVisible(format: ExportFormat) {
    const base = [
      listStatus === 'all'
        ? ''
        : (STATUSES.find((option) => option.value === listStatus)?.label ?? ''),
      activeMethod ? cardName(activeMethod) : '',
      activeCategory ?? '',
    ];
    const name = exportFileName(
      saoDate(new Date()),
      [...base, periodLabel(period, range), needle],
      format,
    );
    setExporting(true);
    setError('');
    let file: File;
    try {
      const content = await exportContent(format, [
        periodText(period, range),
        ...base,
        needle ? `Busca: ${query.trim()}` : '',
      ]);
      file = new File([content], name, { type: MIME[format] });
    } catch {
      setError('Não foi possível gerar o arquivo. Tente de novo.');
      return;
    } finally {
      setExporting(false);
    }
    // No celular, a folha de compartilhar (Salvar em Arquivos, AirDrop…);
    // no computador, o download direto.
    const touch = window.matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name });
        return;
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Um mês da lista: total, quanto está fora das contas, dias e parcelas.
  const creditAccounts = new Set(
    cycles
      .filter((cycle) => cycle.kind === 'credit')
      .map((cycle) => cycle.account),
  );
  const monthSection = ([month, items]: [string, FinancialEntry[]]) => {
    const counted = items.filter((entry) => !entry.excluded_from_totals);
    const hidden = items.filter((entry) => entry.excluded_from_totals);
    const fullSum = (list: FinancialEntry[]) =>
      list.reduce(
        (total, entry) => total.plus(fullAmount(entry)),
        new Decimal(0),
      );
    const onCard = hidden.filter((entry) => creditAccounts.has(entry.account));
    const offCard = hidden.filter(
      (entry) => !creditAccounts.has(entry.account),
    );
    const daily = items.filter((entry) => !isInstallment(entry));
    const installments = items.filter(isInstallment);
    return (
      <section key={month} aria-label={monthName(month)}>
        <div className="flex items-baseline justify-between gap-3 px-1">
          <h2 className="text-sm font-semibold first-letter:uppercase">
            {monthName(month)}
          </h2>
          <p className="shrink-0 text-xs text-muted-foreground">
            <Private>
              <span className="font-semibold tabular-nums text-foreground">
                {money(sum(counted))}
              </span>
            </Private>{' '}
            {/* Quanto do mês está fora das contas (olhinho). */}
            {hidden.length > 0 && (
              <>
                ·{' '}
                <span className="inline-flex items-baseline gap-1">
                  <EyeOff aria-hidden className="size-3 translate-y-0.5" />
                  <span className="sr-only">Fora das contas:</span>
                  <Private>
                    <span className="tabular-nums">
                      {money(fullSum(hidden))}
                    </span>
                  </Private>
                </span>{' '}
              </>
            )}
            · {items.length} {items.length === 1 ? 'gasto' : 'gastos'}
          </p>
        </div>
        {/* O que saiu fora dos cartões não entra em fatura nenhuma: separado,
            o total do filtro não parece ser o das faturas. */}
        {listStatus === 'excluded' && offCard.length > 0 && (
          <p className="mt-1 px-1 text-xs text-muted-foreground">
            <Private>
              <span className="tabular-nums">{money(fullSum(onCard))}</span>
            </Private>{' '}
            nos cartões ·{' '}
            <Private>
              <span className="tabular-nums">{money(fullSum(offCard))}</span>
            </Private>{' '}
            {offCard.every((entry) => entry.account === 'Pix')
              ? 'no Pix'
              : 'fora dos cartões'}
          </p>
        )}
        <div className="mt-2 rounded-3xl border bg-card px-3 pb-2 md:px-4">
          {daily.length > 0 && (
            <ExpenseDayList
              entries={daily}
              cards={sortedCards}
              onOpen={openEntry}
              cancelled={cancelled}
            />
          )}
          {/* Parcelas no fim do mês. */}
          {installments.length > 0 && (
            <>
              <p className="px-2 pt-3 pb-0.5 text-[11px] font-medium uppercase tracking-[.1em] text-muted-foreground">
                Parcelas
              </p>
              <ExpenseDayList
                entries={installments}
                cards={sortedCards}
                onOpen={openEntry}
                days={false}
                cancelled={cancelled}
              />
            </>
          )}
        </div>
      </section>
    );
  };

  return (
    <main className="min-h-dvh bg-background pb-[max(2rem,env(safe-area-inset-bottom))]">
      <AppHeader onRefresh={refresh} />
      <div className="app-container pt-3">
        <NavigationBackButton />
      </div>

      <div className="app-container py-6 md:py-9">
        <div className="mx-auto max-w-3xl lg:max-w-none">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-[.16em] text-muted-foreground">
                Extrato
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">
                Seus gastos
              </h1>
            </div>
            <div className="flex shrink-0 gap-2">
              <DropdownMenu
                onOpenChange={(open) => {
                  if (!open) return;
                  void loadPdf().catch(() => undefined);
                  void loadXlsx().catch(() => undefined);
                }}
              >
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="glass-quiet"
                      disabled={!exported.length || exporting}
                      aria-label={
                        filtered
                          ? `Exportar ${exported.length} gastos filtrados`
                          : `Exportar ${exported.length} gastos`
                      }
                    />
                  }
                >
                  <Download />
                  {exporting ? 'Gerando…' : 'Exportar'}
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-72 rounded-[22px] p-2"
                >
                  {EXPORTS.map(({ format, label, hint, icon: Icon }) => (
                    <DropdownMenuItem
                      key={format}
                      className="min-h-14 gap-3 rounded-[14px] px-3 py-2"
                      onClick={() => void exportVisible(format)}
                    >
                      <Icon className="size-5 text-muted-foreground" />
                      <span className="min-w-0">
                        <span className="block font-medium">{label}</span>
                        <span className="block text-xs text-muted-foreground">
                          {hint}
                        </span>
                      </span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <Button variant="glass" onClick={() => setEntryOpen(true)}>
                <Plus />
                Novo
              </Button>
            </div>
          </div>

          {error && (
            <p className="mt-5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm">
              {error}
            </p>
          )}

          {/* Celular: uma coluna. Computador: resumo, busca, filtros e revisão
              à esquerda; a lista à direita. */}
          <div className="lg:mt-6 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-8 lg:gap-y-6 xl:grid-cols-[24rem_minmax(0,1fr)]">
            {/* O mês em destaque. */}
            <section className="mt-6 rounded-3xl border bg-card p-5 md:p-6 lg:col-start-1 lg:row-start-1 lg:mt-0">
              <p className="text-xs text-muted-foreground first-letter:uppercase">
                {monthName(currentMonth)}
                {activeMethod ? ` · ${cardName(activeMethod)}` : ''}
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="text-4xl font-semibold tracking-tight tabular-nums">
                  <Private>{money(monthTotal)}</Private>
                </p>
                {change !== null && (
                  <span
                    className={cn(
                      'inline-flex items-center gap-0.5 text-xs font-medium',
                      change > 0
                        ? 'text-destructive'
                        : 'text-emerald-600 dark:text-emerald-400',
                    )}
                  >
                    {change > 0 ? (
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    ) : (
                      <ArrowDownRight className="size-3.5" aria-hidden="true" />
                    )}
                    {Math.abs(change)}% vs. {shortMonth(lastMonth)} até o dia{' '}
                    {today}
                  </span>
                )}
              </div>

              {/* A divisão por meio de pagamento, na cor de cada um. */}
              {methodsTotal.gt(0) && (
                <div
                  aria-hidden="true"
                  className="mt-5 flex h-2 gap-0.5 overflow-hidden rounded-full"
                >
                  {byMethod.map(([account, value]) => (
                    <span
                      key={account}
                      className={cn(
                        'h-full rounded-full transition-opacity',
                        activeMethod &&
                          activeMethod !== account &&
                          'opacity-25',
                      )}
                      style={{
                        width: `${value.div(methodsTotal).times(100).toNumber()}%`,
                        backgroundColor:
                          PAYMENT_METHOD_COLOUR[
                            resolvePaymentMethod(account, sortedCards)
                          ],
                      }}
                    />
                  ))}
                </div>
              )}

              <dl className="mt-5 grid grid-cols-3 gap-3 border-t pt-4">
                <Stat label="Compras">{thisMonth.length}</Stat>
                <Stat label="Média">
                  <Private>
                    {money(
                      thisMonth.length
                        ? monthTotal.div(thisMonth.length)
                        : new Decimal(0),
                    )}
                  </Private>
                </Stat>
                <Stat label="Maior" hint={biggest?.description}>
                  <Private>
                    {money(biggest ? countedAmount(biggest) : new Decimal(0))}
                  </Private>
                </Stat>
              </dl>
            </section>

            {/* Busca e filtros. */}
            <div className="mt-6 flex flex-col gap-4 lg:col-start-1 lg:row-start-2 lg:mt-0">
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar gastos"
                  aria-label="Buscar gastos"
                  className="h-11 pr-10 pl-10"
                />
                {query && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setQuery('')}
                    aria-label="Limpar busca"
                    className="absolute top-1/2 right-1.5 -translate-y-1/2"
                  >
                    <X />
                  </Button>
                )}
              </div>

              {/* Situação em pílula (como a da home): toque ou arraste. */}
              <PillSwitch
                label="Situação"
                value={status}
                onChange={setStatus}
                options={STATUSES.map((option) => ({
                  ...option,
                  count:
                    option.value === 'all' ? 0 : byStatus[option.value].length,
                }))}
              />

              {/* Cartões em lista: logo e nome; o escolhido com ✓. */}
              {byMethod.length > 1 && (
                <fieldset className="m-0 min-w-0 rounded-3xl border bg-card p-1">
                  <legend className="sr-only">Cartão</legend>
                  <CardRow
                    active={!activeMethod}
                    onClick={() => setMethod(null)}
                    mark={
                      <span
                        aria-hidden="true"
                        className="grid size-6 shrink-0 place-items-center rounded-full bg-muted"
                      >
                        <CreditCard className="size-3.5" />
                      </span>
                    }
                  >
                    Todos os cartões
                  </CardRow>
                  {byMethod.map(([account]) => (
                    <CardRow
                      key={account}
                      active={activeMethod === account}
                      // Tocar no escolhido volta para todos.
                      onClick={() =>
                        setMethod(activeMethod === account ? null : account)
                      }
                      mark={
                        <PaymentCardIcon
                          bankId={resolvePaymentMethod(account, sortedCards)}
                          size="sm"
                        />
                      }
                    >
                      {cardName(account)}
                    </CardRow>
                  ))}
                </fieldset>
              )}

              {/* Período em chips; "Escolher datas" abre o de/até. */}
              <fieldset className="m-0 min-w-0">
                <legend className="mb-2 px-1 text-xs font-medium text-muted-foreground">
                  Período
                </legend>
                <ScrollArea
                  orientation="horizontal"
                  className="scroll-bleed lg:mx-0"
                >
                  <div className="flex w-max gap-2 pb-1">
                    {PERIODS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={period === option.value}
                        onClick={() => setPeriod(option.value)}
                        className={cn(
                          'vetra-glass flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2',
                          period === option.value && 'vetra-glass-primary',
                        )}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </ScrollArea>
                {period === 'custom' && (
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <label
                      htmlFor="ledger-from"
                      className="grid min-w-0 gap-1.5 text-xs text-muted-foreground"
                    >
                      De
                      <DateInput
                        id="ledger-from"
                        value={from}
                        onValueChange={setFrom}
                        required={false}
                      />
                    </label>
                    <label
                      htmlFor="ledger-to"
                      className="grid min-w-0 gap-1.5 text-xs text-muted-foreground"
                    >
                      Até
                      <DateInput
                        id="ledger-to"
                        value={to}
                        onValueChange={setTo}
                        required={false}
                      />
                    </label>
                  </div>
                )}
              </fieldset>

              {categories.length > 1 && (
                <label
                  htmlFor="ledger-category"
                  className="grid min-w-0 gap-2 text-xs font-medium text-muted-foreground"
                >
                  <span className="px-1">Categoria</span>
                  <Select
                    value={activeCategory ?? 'all'}
                    onValueChange={(value) =>
                      setCategory(!value || value === 'all' ? null : value)
                    }
                  >
                    <SelectTrigger
                      id="ledger-category"
                      className="h-11 w-full min-w-0 text-sm text-foreground"
                    >
                      <SelectValue>
                        {(value: string) =>
                          value === 'all' ? 'Todas as categorias' : value
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent
                      side="bottom"
                      alignItemWithTrigger={false}
                      collisionAvoidance={{ side: 'none', align: 'shift' }}
                      className="max-h-[min(16rem,var(--available-height))] overflow-y-auto overscroll-contain"
                    >
                      <SelectItem value="all">Todas as categorias</SelectItem>
                      {categories.map((value) => (
                        <SelectItem key={value} value={value}>
                          {value}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
              )}

              {/* Quantas vão no arquivo, com o filtro aplicado. */}
              {filtered && (
                <div className="flex items-center justify-between gap-3 px-1 text-xs text-muted-foreground">
                  <span>
                    {exported.length}{' '}
                    {exported.length === 1 ? 'gasto' : 'gastos'} no filtro ·{' '}
                    <Private>
                      <span className="font-medium tabular-nums text-foreground">
                        {money(
                          exported.reduce(
                            (total, entry) => total.plus(fullAmount(entry)),
                            new Decimal(0),
                          ),
                        )}
                      </span>
                    </Private>
                  </span>
                  <Button
                    variant="glass-quiet"
                    size="sm"
                    onClick={clearFilters}
                  >
                    Limpar filtros
                  </Button>
                </div>
              )}
            </div>

            {/* A lista. */}
            <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1">
              {/* O nome do filtro (a pílula só tem ícones). */}
              {listStatus !== 'all' && (
                <div className="mt-6 mb-4 flex items-center justify-between gap-3 px-1 lg:mt-0 lg:mb-6">
                  <p className="text-sm">
                    <span className="font-semibold">
                      {
                        STATUSES.find((option) => option.value === listStatus)
                          ?.label
                      }
                    </span>
                    <span className="text-muted-foreground">
                      {' '}
                      · {byStatus[listStatus].length}{' '}
                      {byStatus[listStatus].length === 1 ? 'compra' : 'compras'}
                    </span>
                  </p>
                  <Button
                    variant="glass-quiet"
                    size="sm"
                    onClick={() => setStatus('all')}
                  >
                    Limpar
                  </Button>
                </div>
              )}
              {/* Os gastos, por mês e dia. */}
              <div className="mt-6 space-y-6 lg:mt-0">
                {/* Meses que ainda vão vir (parcelas previstas), recolhidos
                    para não empurrar o mês atual para baixo. */}
                {settled && future.length > 0 && (
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3 text-sm [&::-webkit-details-marker]:hidden">
                      <span className="font-semibold">Próximos meses</span>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        {future.length} {future.length === 1 ? 'mês' : 'meses'}
                        <ChevronDown
                          aria-hidden
                          className="size-4 transition-transform group-open:rotate-180"
                        />
                      </span>
                    </summary>
                    <div className="mt-4 space-y-6">
                      {future.map(monthSection)}
                    </div>
                  </details>
                )}
                {(settled ? present : present.slice(0, 1)).map(monthSection)}
                {!byMonth.length && (
                  <div className="rounded-3xl border border-dashed p-8 text-center">
                    <p className="text-sm font-medium">
                      {needle ? 'Nada encontrado' : 'Nenhum gasto aqui'}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {filtered
                        ? 'Tente outro filtro ou outra busca.'
                        : 'Toque em + para lançar a primeira compra.'}
                    </p>
                    {filtered && (
                      <Button
                        variant="glass-quiet"
                        size="sm"
                        className="mt-4"
                        onClick={clearFilters}
                      >
                        Limpar filtros
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Possíveis duplicatas, só quando houver alguma. */}
            <div className="lg:col-start-1 lg:row-start-3">
              <ExpenseAssistant
                heading="Revisar"
                weekly={false}
                userId={userId}
                entries={expenses}
                cards={sortedCards}
                onChanged={reload}
              />
            </div>
          </div>
        </div>
      </div>

      {selected && (
        <EntryDetails
          key={selected.id}
          onDelete={deleteEntry}
          entry={selected}
          cards={sortedCards}
          onClose={() => {
            setSelected(null);
            // Tira o `?lancamento=` sem recarregar: voltar não reabre.
            if (openEntryId)
              window.history.replaceState(null, '', '/financeiro');
          }}
          onRuleApplied={reload}
          onSaved={(updated) =>
            setEntries((previous) =>
              previous.map((entry) =>
                entry.id === updated.id ? updated : entry,
              ),
            )
          }
        />
      )}
      {entryOpen && (
        <ExpenseEntryDialog
          cards={sortedCards}
          onClose={() => setEntryOpen(false)}
          onSaved={() => void refresh()}
        />
      )}
    </main>
  );
}

/** Linha da lista de cartões: a escolhida em destaque, com ✓. */
function CardRow({
  active,
  onClick,
  mark,
  children,
}: {
  active: boolean;
  onClick: () => void;
  mark: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'flex h-11 w-full min-w-0 items-center gap-3 rounded-2xl px-3 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2',
        active
          ? 'bg-muted font-semibold text-foreground'
          : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
      )}
    >
      {mark}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {active && <Check aria-hidden="true" className="size-4 shrink-0" />}
    </button>
  );
}

function Stat({
  label,
  hint,
  children,
}: {
  label: string;
  /** Linha de apoio (o nome do maior gasto). */
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-semibold tabular-nums">
        {children}
      </dd>
      {hint && (
        <dd className="truncate text-[11px] text-muted-foreground">{hint}</dd>
      )}
    </div>
  );
}
