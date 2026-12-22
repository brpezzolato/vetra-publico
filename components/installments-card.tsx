'use client';

import { useEffect, useMemo, useState } from 'react';
import Decimal from 'decimal.js';
import Link from '@/components/navigation-link';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { Private } from '@/components/private-value';
import { ArrowRightSymbol } from '@/components/ui/glass-button';
import { Skeleton } from '@/components/ui/skeleton';
import { monthLabel } from '@/lib/financial-visualizations';
import {
  loadInstallmentSchedule,
  type InstallmentMonth,
  type InstallmentSchedule,
} from '@/lib/installments';
import { money } from '@/lib/money';
import { resolvePaymentMethod, type PaymentCard } from '@/lib/payment-cards';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

/** Meses na mini linha do tempo e compras listadas no card. */
const MONTHS = 6;
const PLANS = 3;

const left = (month: InstallmentMonth) =>
  Decimal.max(0, new Decimal(month.total).minus(month.paid));
const year = (month: string) => `’${month.slice(2, 4)}`;

/** Card da home: o que vem na próxima fatura, os meses seguintes e as
 * compras que mais pesam; abre /parcelamentos. Os mesmos números da página
 * (lib/installments.ts), no mesmo visual. Sem parcelas, some; na aba da home,
 * que não pode ficar vazia, avisa. */
export function InstallmentsCard({
  pulse,
  flat = false,
}: {
  pulse?: unknown;
  /** Dentro de outro cartão (aba Parcelas da home): sem borda nem fundo. */
  flat?: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [data, setData] = useState<{
    schedule: InstallmentSchedule;
    cards: PaymentCard[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadInstallmentSchedule(supabase)
      .then((result) => {
        if (!alive) return;
        setFailed(!!result.error);
        if (!result.error)
          setData({ schedule: result.schedule, cards: result.cards });
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
    // `pulse` muda quando os lançamentos da home mudam: recarrega junto.
  }, [supabase, pulse]);
  if (!data?.schedule.plans.length) {
    if (!flat) return null;
    if (!data && !failed)
      return (
        <div className="grid gap-3" aria-hidden="true">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-8 w-44" />
          <Skeleton className="mt-2 h-14 rounded-2xl" />
          <Skeleton className="h-14 rounded-2xl" />
        </div>
      );
    return (
      <div>
        <h2 className="text-sm font-medium">Parcelamentos</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {data
            ? 'Nenhuma parcela pela frente.'
            : 'Não foi possível carregar as parcelas. Saia e volte a esta tela para tentar de novo.'}
        </p>
      </div>
    );
  }
  const { schedule, cards } = data;
  // A próxima com algo a pagar; a antecipada não conta.
  const open = schedule.months.filter((month) => left(month).gt(0));
  const next = open[0];
  // O último mês com parcela dele (um mês só de fora das contas não conta).
  const last = schedule.months.findLast((month) =>
    new Decimal(month.total).gt(0),
  )!;
  const ahead = open.slice(0, MONTHS);
  const top = Decimal.max(...ahead.map(left), 0.01);
  const count = schedule.plans.length;
  // As que mais pesam no que falta.
  const heaviest = [...schedule.plans]
    .sort((a, b) => new Decimal(b.remainingTotal).comparedTo(a.remainingTotal))
    .slice(0, PLANS);
  const more = count - heaviest.length;

  return (
    <section
      className={cn(!flat && 'rounded-3xl border bg-card p-5 shadow-sm md:p-6')}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-medium">Parcelamentos</h2>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            <Private>{money(schedule.total)}</Private> no total · {count}{' '}
            {count === 1 ? 'compra' : 'compras'} · até {monthLabel(last.month)}{' '}
            {year(last.month)}
          </p>
        </div>
        <Link
          href="/parcelamentos"
          className="vetra-glass inline-flex min-h-9 shrink-0 items-center gap-1.5 px-3 text-xs font-medium"
        >
          Ver meses
          <ArrowRightSymbol className="size-3.5" />
        </Link>
      </div>

      {next && (
        <div className="mt-4 flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground first-letter:uppercase">
              {monthLabel(next.month, 'long')}
            </p>
            <p className="mt-0.5 text-3xl font-semibold tracking-tight tabular-nums">
              <Private>{money(left(next))}</Private>
            </p>
          </div>
          {/* Os próximos meses: a próxima fatura em destaque. */}
          <ol
            aria-label="Próximos meses"
            className="flex h-14 shrink-0 items-end gap-1.5"
          >
            {ahead.map((month, index) => (
              <li
                key={month.month}
                className="flex h-full w-5 flex-col items-center justify-end gap-1"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'w-full rounded-md',
                    index === 0
                      ? 'bg-[#2a78d6] dark:bg-[#3987e5]'
                      : 'bg-foreground/15',
                  )}
                  style={{
                    height: `${Math.max(8, left(month).div(top).times(100).toNumber())}%`,
                  }}
                />
                <span className="text-[10px] leading-none text-muted-foreground">
                  <span aria-hidden="true">
                    {monthLabel(month.month).charAt(0).toUpperCase()}
                  </span>
                  <span className="sr-only">
                    {monthLabel(month.month, 'long')}:{' '}
                    <Private>{money(left(month))}</Private>
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <ul className="mt-4 divide-y divide-border/50 border-t">
        {heaviest.map((plan) => (
          <li key={plan.id} className="flex items-center gap-3 py-3">
            <PaymentCardIcon
              bankId={resolvePaymentMethod(plan.account, cards)}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{plan.description}</p>
              <p className="truncate text-xs text-muted-foreground tabular-nums">
                {plan.next}/{plan.of} · <Private>{money(plan.amount)}</Private>{' '}
                por mês
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-medium tabular-nums">
                <Private>{money(plan.remainingTotal)}</Private>
              </p>
              <p className="text-xs text-muted-foreground">
                falta{plan.remaining === 1 ? '' : 'm'} {plan.remaining}
              </p>
            </div>
          </li>
        ))}
      </ul>
      {more > 0 && (
        <p className="border-t pt-3 text-xs text-muted-foreground">
          E mais {more} {more === 1 ? 'compra' : 'compras'} em Parcelamentos.
        </p>
      )}
    </section>
  );
}
