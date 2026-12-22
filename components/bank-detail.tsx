'use client';

import { dateFormat } from '@/lib/intl-cache';
import { bankColour } from '@/lib/bank-colors';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PiggyBank } from 'lucide-react';
import { AdjustBalanceDialog } from '@/components/bank-dialogs';
import { RechargeDialog } from '@/components/benefit-dialogs';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { AppHeader } from '@/components/app-header';
import Link from '@/components/navigation-link';
import { NavigationBackButton } from '@/components/navigation-back-button';
import { Private } from '@/components/private-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { createClient } from '@/lib/supabase/client';
import type { BankDetail, BankTransaction } from '@/lib/bank-detail';
import { bankName, type BankId } from '@/lib/banks';
import { subscribeManualRefresh } from '@/lib/manual-refresh';
import { findPassThroughs, type PassThrough } from '@/lib/bank-flows';
import { money } from '@/lib/money';
import {
  shortDay,
  Metric,
  type StatementItem,
  PassThroughRow,
  TransactionRow,
  BankTransactionDialog,
  CardSummary,
  BalanceChart,
} from '@/components/bank-detail-parts';

/* Extrato de uma conta (/bancos/[banco]?conta=…), aberto pelos saldos da home:
   saldo, evolução, entradas/saídas, categorias, cartão, cofrinhos e extrato por
   dia. Dados de /api/finance/banks/[banco] (lib/bank-detail-query.ts). */

const PERIODS = [30, 60, 90] as const;

const dayFormat = dateFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const todayKey = () =>
  dateFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

/** "Hoje", "Ontem" ou "quinta-feira, 25 de setembro". */
function dayLabel(day: string) {
  const today = todayKey();
  const yesterday = dateFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(Date.now() - 86_400_000));
  if (day === today) return 'Hoje';
  if (day === yesterday) return 'Ontem';
  const label = dayFormat.format(new Date(`${day}T12:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** "Saldo informado hoje" ou "em 12 de dez.". */
function openingLabel(iso: string) {
  const day = dateFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));
  return day === todayKey()
    ? 'Saldo informado hoje'
    : `Saldo informado em ${shortDay.format(new Date(`${day}T12:00:00Z`))}`;
}

/** Saldo no fim de cada dia, de trás para a frente a partir do atual. */
function balanceSeries(detail: BankDetail) {
  const byDay = new Map<string, number>();
  for (const transaction of detail.transactions)
    byDay.set(
      transaction.date,
      (byDay.get(transaction.date) ?? 0) + transaction.amount,
    );
  const points: { day: string; balance: number }[] = [];
  let balance = detail.balance;
  for (let i = 0; i <= detail.days; i++) {
    const day = dateFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
    }).format(new Date(Date.now() - i * 86_400_000));
    points.push({ day, balance });
    balance -= byDay.get(day) ?? 0;
  }
  return points.reverse();
}

/* Última leitura por banco e período, só em memória: volta sem esperar e
   só redesenha se mudou. */
const memory = new Map<string, { detail: BankDetail; signature: string }>();

async function fetchDetail(bank: BankId, account: string | null, days: number) {
  const search = new URLSearchParams({ days: String(days) });
  if (account) search.set('conta', account);
  const response = await fetch(`/api/finance/banks/${bank}?${search}`, {
    cache: 'no-store',
  });
  const body = (await response.json().catch(() => ({}))) as {
    detail?: BankDetail;
    error?: string;
  };
  if (!response.ok || !body.detail)
    throw new Error(body.error ?? 'Não foi possível abrir esta conta.');
  return body.detail;
}

export function BankDetailScreen({
  bank,
  account,
}: {
  bank: BankId;
  account: string | null;
}) {
  const color = bankColour(bank);
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const key = `${bank}:${account ?? ''}:${days}`;
  const [adjusting, setAdjusting] = useState(false);
  const [recharging, setRecharging] = useState(false);
  const [detail, setDetail] = useState<BankDetail | null>(
    () => memory.get(key)?.detail ?? null,
  );
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | 'in' | 'out' | 'internal'>(
    'all',
  );

  const load = useCallback(async () => {
    try {
      const next = await fetchDetail(bank, account, days);
      const signature = JSON.stringify(next);
      setError('');
      if (memory.get(key)?.signature === signature) return;
      memory.set(key, { detail: next, signature });
      setDetail(next);
    } catch (reason) {
      if (!memory.get(key))
        setError(
          reason instanceof Error ? reason.message : 'Não foi possível abrir.',
        );
    }
  }, [bank, account, days, key]);

  // Movimentação aberta no detalhe.
  const [selected, setSelected] = useState<BankTransaction | null>(null);
  /** Apaga da tabela de onde veio; o saldo da conta é refeito. */
  const remove = async (transaction: BankTransaction) => {
    const table = {
      entry: 'financial_entries',
      transfer: 'account_transfers',
      invoice: 'card_invoice_payments',
      vault: 'transactions',
    }[transaction.source];
    const { error: failure } = await createClient()
      .from(table)
      .delete()
      // Transferência entre contas tem duas pontas (":in" e ":out").
      .eq('id', transaction.id.replace(/:(in|out)$/, ''));
    if (failure) return false;
    setSelected(null);
    await load();
    return true;
  };
  /** Liga/desliga a entrada no "Entrou"; o saldo não muda. */
  const toggleIncome = async (id: string, counted: boolean) => {
    const set = (value: boolean) => {
      const change = (item: BankTransaction) =>
        item.id === id ? { ...item, excluded: !value } : item;
      setDetail(
        (current) =>
          current && {
            ...current,
            transactions: current.transactions.map(change),
          },
      );
      setSelected((current) => current && change(current));
    };
    set(counted);
    const { error: failure } = await createClient()
      .from('financial_entries')
      .update({ excluded_from_totals: !counted })
      .eq('id', id);
    if (failure) {
      set(!counted);
      setError('Não foi possível salvar. Tente de novo.');
      return;
    }
    memory.delete(key);
  };

  useEffect(() => subscribeManualRefresh(load), [load]);

  useEffect(() => {
    let alive = true;
    void Promise.resolve().then(() => {
      if (!alive) return;
      setDetail(memory.get(key)?.detail ?? null);
      return load();
    });
    return () => {
      alive = false;
    };
  }, [key, load]);

  // Repasses: entrada e saída de mesmo valor, próximas (lib/bank-flows.ts).
  const passThroughs = useMemo(
    () =>
      detail
        ? findPassThroughs(detail.transactions)
        : { pairs: [], ids: new Set<string>() },
    [detail],
  );

  const summary = useMemo(() => {
    if (!detail) return null;
    // Entrada que só cobriu um pagamento vai para "movidos", exceto se a
    // saída foi para outra conta do próprio usuário.
    const covering = new Set(
      passThroughs.pairs
        .filter((pair) => pair.out.flow === 'external')
        .map((pair) => pair.in.id),
    );
    // Só movimento com terceiros; transferências internas à parte.
    let income = 0;
    let spent = 0;
    let moved = 0;
    const categories = new Map<string, number>();
    for (const transaction of detail.transactions) {
      if (transaction.flow === 'internal' || covering.has(transaction.id)) {
        moved += Math.abs(transaction.amount);
        continue;
      }
      if (transaction.amount >= 0) {
        // A recarga não é renda, mas aqui é o que entrou no benefício.
        if (!transaction.excluded || detail.benefit)
          income += transaction.amount;
      } else if (!transaction.excluded) {
        spent += -transaction.amount;
        const name = transaction.category ?? 'Outros';
        categories.set(name, (categories.get(name) ?? 0) - transaction.amount);
      }
    }
    return {
      income,
      spent,
      moved,
      categories: [...categories.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5),
    };
  }, [detail, passThroughs]);

  const series = useMemo(() => (detail ? balanceSeries(detail) : []), [detail]);

  const groups = useMemo(() => {
    if (!detail) return [];
    // Entradas/Saídas = terceiros; Internas = entre contas próprias.
    // Repasse aparece no dia da saída, nunca em Entradas.
    const shows = (transaction: BankTransaction) =>
      filter === 'all'
        ? true
        : filter === 'internal'
          ? transaction.flow === 'internal'
          : transaction.flow === 'external' &&
            (filter === 'in'
              ? transaction.amount >= 0
              : transaction.amount < 0);
    const showsPair = (pair: PassThrough) =>
      filter === 'all' ||
      filter === 'internal' ||
      (filter === 'out' && pair.out.flow === 'external');
    const map = new Map<string, StatementItem[]>();
    const add = (day: string, item: StatementItem) => {
      const list = map.get(day);
      if (list) list.push(item);
      else map.set(day, [item]);
    };
    const pairOf = new Map(
      passThroughs.pairs.map((pair) => [pair.out.id, pair] as const),
    );
    for (const transaction of detail.transactions) {
      const pair = pairOf.get(transaction.id);
      if (pair) {
        if (showsPair(pair)) add(transaction.date, { pair });
        continue;
      }
      if (passThroughs.ids.has(transaction.id)) continue;
      if (shows(transaction)) add(transaction.date, { transaction });
    }
    return [...map.entries()].sort((x, y) => y[0].localeCompare(x[0]));
  }, [detail, filter, passThroughs]);

  return (
    <main className="min-h-dvh bg-background pb-[max(2rem,env(safe-area-inset-bottom))] text-foreground">
      {/* A atualização chega pela inscrição abaixo. */}
      <AppHeader onRefresh={() => undefined} />
      <div className="app-container mx-auto max-w-2xl py-6 md:py-9">
        <NavigationBackButton fallback="/" className="mb-5" />

        {/* Cabeçalho: logo, nome, saldo e quando ele foi informado. */}
        <section className="relative overflow-hidden rounded-[2rem] border bg-card p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full opacity-20 blur-3xl"
            style={{ background: color }}
          />
          <div className="relative flex items-center gap-3">
            <PaymentCardIcon bankId={bank} />
            <div className="min-w-0">
              <h1 className="text-xl font-semibold tracking-tight">
                {detail?.account ?? account ?? bankName(bank)}
              </h1>
              <p className="text-xs text-muted-foreground">
                {detail ? openingLabel(detail.openingAt) : 'Carregando…'}
              </p>
            </div>
          </div>
          <div className="relative mt-6 flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">Saldo disponível</p>
            <div className="flex gap-2">
              {detail?.benefit && (
                <Button
                  size="sm"
                  variant="glass-quiet"
                  onClick={() => setRecharging(true)}
                >
                  Recarga
                </Button>
              )}
              <Button
                size="sm"
                variant="glass-quiet"
                disabled={!detail}
                onClick={() => setAdjusting(true)}
              >
                Ajustar saldo
              </Button>
            </div>
          </div>
          {detail ? (
            <p className="relative mt-1 text-4xl font-semibold tracking-tight tabular-nums">
              <Private>{money(detail.balance)}</Private>
            </p>
          ) : (
            <Skeleton className="relative mt-2 h-10 w-48" />
          )}
          {series.length > 1 && <BalanceChart series={series} color={color} />}
        </section>

        {error && (
          <p role="alert" className="mt-6 text-sm text-muted-foreground">
            {error}
          </p>
        )}

        {/* Período do resumo e do extrato. */}
        <div className="mt-6 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Resumo</h2>
          <div className="flex gap-1.5">
            {PERIODS.map((period) => (
              <Button
                key={period}
                size="sm"
                variant={days === period ? 'glass' : 'glass-quiet'}
                aria-pressed={days === period}
                onClick={() => setDays(period)}
              >
                {period} dias
              </Button>
            ))}
          </div>
        </div>

        {summary ? (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Metric label="Entrou" value={summary.income} tone="in" />
              <Metric label="Saiu" value={summary.spent} tone="out" />
            </div>
            {summary.moved > 0 && (
              <p className="mt-2 px-1 text-xs leading-relaxed text-muted-foreground">
                Fora da conta: <Private>{money(summary.moved)}</Private> movidos
                entre suas contas e cofrinhos
              </p>
            )}
          </>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[0, 1].map((index) => (
              <Skeleton key={index} className="h-20 rounded-2xl" />
            ))}
          </div>
        )}

        {summary && summary.categories.length > 0 && (
          <section className="mt-4 rounded-3xl border bg-card p-5">
            <h2 className="text-sm font-semibold">Para onde foi</h2>
            <ul className="mt-3 space-y-3">
              {summary.categories.map(([name, value]) => (
                <li key={name}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate">{name}</span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      <Private>{money(value)}</Private>
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, (value / summary.spent) * 100)}%`,
                        background: color,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Cartão e cofrinhos do mesmo banco. */}
        {detail && (detail.card || detail.vaults.count > 0) && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {detail.card && <CardSummary card={detail.card} color={color} />}
            {detail.vaults.count > 0 && (
              <Link
                href="/cofrinhos"
                className="flex items-center gap-3 rounded-3xl border bg-card p-5 transition-colors hover:bg-muted/40"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted">
                  <PiggyBank className="size-5 text-muted-foreground" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">
                    {detail.vaults.count === 1
                      ? '1 cofrinho'
                      : `${detail.vaults.count} cofrinhos`}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    <Private>{money(detail.vaults.total)}</Private> guardados
                  </span>
                </span>
              </Link>
            )}
          </div>
        )}

        {/* O extrato, por dia. */}
        <section className="mt-8">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Extrato</h2>
            <div className="flex gap-1.5">
              {(
                [
                  ['all', 'Tudo'],
                  ['in', 'Entradas'],
                  ['out', 'Saídas'],
                  ['internal', 'Internas'],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  size="sm"
                  variant={filter === value ? 'glass' : 'glass-quiet'}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
          {!detail ? (
            <div className="mt-4 space-y-2">
              {[0, 1, 2, 3].map((index) => (
                <Skeleton key={index} className="h-16 rounded-2xl" />
              ))}
            </div>
          ) : groups.length === 0 ? (
            <p className="mt-6 rounded-3xl border bg-card p-6 text-center text-sm text-muted-foreground">
              Nada neste período.
            </p>
          ) : (
            <div className="mt-4 space-y-5">
              {groups.map(([day, items]) => (
                <div key={day}>
                  <p className="px-1 text-xs font-medium text-muted-foreground">
                    {dayLabel(day)}
                  </p>
                  <ul className="mt-2 divide-y overflow-hidden rounded-3xl border bg-card">
                    {items.map((item) =>
                      'pair' in item ? (
                        <PassThroughRow
                          key={`${item.pair.in.id}-${item.pair.out.id}`}
                          pair={item.pair}
                        />
                      ) : (
                        <TransactionRow
                          key={item.transaction.id}
                          transaction={item.transaction}
                          onOpen={() => setSelected(item.transaction)}
                        />
                      ),
                    )}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      {selected && (
        <BankTransactionDialog
          key={selected.id}
          transaction={selected}
          accountName={detail?.account ?? bankName(bank)}
          counted={
            selected.source === 'entry' &&
            selected.amount > 0 &&
            !detail?.benefit
              ? !selected.excluded
              : undefined
          }
          onDelete={() => remove(selected)}
          onCount={(value) => void toggleIncome(selected.id, value)}
          onClose={() => setSelected(null)}
        />
      )}
      {recharging && detail && (
        <RechargeDialog
          account={detail.account}
          onClose={() => setRecharging(false)}
          onSaved={load}
        />
      )}
      {adjusting && detail && (
        <AdjustBalanceDialog
          account={detail.account}
          balance={detail.balance}
          onClose={() => setAdjusting(false)}
          onSaved={load}
        />
      )}
    </main>
  );
}
