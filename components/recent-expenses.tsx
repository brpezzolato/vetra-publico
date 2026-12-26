'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import Decimal from 'decimal.js';
import { dayLabel, ExpenseDayList } from '@/components/expense-line';
import Link from '@/components/navigation-link';
import { Private } from '@/components/private-value';
import { Button } from '@/components/ui/button';
import {
  ArrowRightSymbol,
  ChevronLeftSymbol,
  ChevronRightSymbol,
} from '@/components/ui/glass-button';
import { saoDate } from '@/lib/expense-insights';
import type { FinancialEntry } from '@/lib/financial-tracker';
import type { PaymentCard } from '@/lib/payment-cards';
import { money } from '@/lib/money';

/* "Últimos gastos" da home: uma página por dia.
   A primeira é sempre hoje, mesmo vazia; depois cada dia que teve gasto, com
   todos os gastos dele, por mais que sejam. A altura do cartão varia. */

export function RecentExpenses({
  entries,
  cards,
  available,
  onOpen,
  framed = true,
}: {
  /** Já só os gastos, do mais novo para o mais antigo. */
  entries: FinancialEntry[];
  cards: PaymentCard[];
  available: boolean;
  onOpen: (entry: FinancialEntry) => void;
  /** Sem a moldura de cartão: dentro do cartão das abas da home. */
  framed?: boolean;
}) {
  const [page, setPage] = useState(0);
  const today = saoDate(new Date());
  // Hoje primeiro; depois os dias com gasto, do mais novo ao mais velho.
  const days = useMemo(
    () => [
      today,
      ...new Set(
        entries
          .map((entry) => saoDate(entry.occurred_at))
          .filter((day) => day < today),
      ),
    ],
    [entries, today],
  );
  const pages = days.length;
  const current = Math.min(page, pages - 1);
  const day = days[current]!;
  // Dia mais curto com a tela rolada até as setas: a rolagem sobe junto e as
  // setas continuam sob o dedo, em vez de a tela parar no vazio.
  const barRef = useRef<HTMLDivElement>(null);
  const barTop = useRef<number | null>(null);
  const goTo = (next: number) => {
    barTop.current = barRef.current?.getBoundingClientRect().top ?? null;
    setPage(next);
  };
  useLayoutEffect(() => {
    const before = barTop.current;
    barTop.current = null;
    if (before === null || !barRef.current) return;
    const moved = barRef.current.getBoundingClientRect().top - before;
    if (moved < 0) window.scrollBy({ top: moved, behavior: 'instant' });
  }, [current]);
  const visible = entries.filter((entry) => saoDate(entry.occurred_at) === day);
  const spentToday = entries
    .filter(
      (entry) =>
        saoDate(entry.occurred_at) === today && !entry.excluded_from_totals,
    )
    .reduce((sum, entry) => sum.plus(entry.amount), new Decimal(0));

  return (
    <section
      className={
        framed
          ? 'overflow-hidden rounded-3xl border bg-card shadow-sm'
          : 'overflow-hidden'
      }
    >
      <div className="flex items-center justify-between gap-3 px-5 pt-5 md:px-6 md:pt-6">
        <div className="min-w-0">
          <h2 className="font-semibold">Últimos gastos</h2>
          {available && (
            <p className="mt-1 text-xs text-muted-foreground">
              {spentToday.gt(0) ? (
                <>
                  Hoje você gastou <Private>{money(spentToday)}</Private>
                </>
              ) : (
                'Nenhum gasto hoje'
              )}
            </p>
          )}
        </div>
        <Link
          href="/financeiro"
          className="vetra-glass inline-flex min-h-9 shrink-0 items-center gap-1.5 px-3 text-xs font-medium"
        >
          <span className="hidden min-[430px]:inline">Ver extrato</span>
          <ArrowRightSymbol className="size-3.5" />
        </Link>
      </div>

      {available && entries.length ? (
        <>
          {visible.length ? (
            <div className="px-3 pt-1 pb-3 md:px-4">
              <ExpenseDayList entries={visible} cards={cards} onOpen={onOpen} />
            </div>
          ) : (
            <p className="px-5 pt-4 pb-6 text-sm text-muted-foreground md:px-6">
              Use a seta para ver os dias anteriores.
            </p>
          )}
          {pages > 1 && (
            <div
              ref={barRef}
              className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-t px-5 py-3 md:px-6"
            >
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="glass-quiet"
                  size="icon"
                  aria-label="Dia seguinte"
                  disabled={current === 0}
                  onClick={() => goTo(Math.max(0, current - 1))}
                >
                  <ChevronLeftSymbol />
                </Button>
                {/* Atalho: só fora de hoje, depois da seta para ela não sair
                    do lugar. */}
                {current > 0 && (
                  <Button
                    type="button"
                    variant="glass-quiet"
                    className="px-3 text-xs"
                    aria-label="Voltar para hoje"
                    onClick={() => goTo(0)}
                  >
                    Hoje
                  </Button>
                )}
              </div>
              <span
                aria-live="polite"
                className="text-center text-xs tabular-nums text-muted-foreground first-letter:uppercase"
              >
                {dayLabel(day, today)}
              </span>
              <Button
                type="button"
                variant="glass-quiet"
                size="icon"
                className="justify-self-end"
                aria-label="Dia anterior"
                disabled={current >= pages - 1}
                onClick={() => goTo(Math.min(pages - 1, current + 1))}
              >
                <ChevronRightSymbol />
              </Button>
            </div>
          )}
        </>
      ) : (
        <p className="px-5 pt-4 pb-6 text-sm text-muted-foreground md:px-6">
          {available
            ? 'Nenhum gasto ainda. Toque em Adicionar para lançar o primeiro.'
            : 'Aguardando seus lançamentos…'}
        </p>
      )}
    </section>
  );
}
