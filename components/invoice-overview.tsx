'use client';

// A primeira tela de /faturas: todas as faturas numa lista só, o que vence
// em cada mês e as últimas compras (ver todas
// sem tocar em nada, sem cartão grande). Tocar em qualquer linha abre a
// fatura do cartão.

import { useMemo, type ReactNode } from 'react';
import Decimal from 'decimal.js';
import { CardName, useCardName } from '@/components/card-name';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { Private } from '@/components/private-value';
import {
  dayMonth,
  monthLong,
  monthShort,
  PaidMark,
  shownAmount,
  type CardLimit,
} from '@/components/invoice-parts';
import type { CreditCardInvoices } from '@/lib/card-invoices';
import { saoDate } from '@/lib/expense-insights';
import { latestPurchases, openByMonth } from '@/lib/invoice-overview';
import { numberFormat } from '@/lib/intl-cache';
import { money } from '@/lib/money';
import type { PaymentCard } from '@/lib/payment-cards';

/** Valor curto da coluna: 503, 1,8 mil. */
const shortAmount = (value: Decimal) =>
  value.lt(1000)
    ? value.toFixed(0)
    : numberFormat('pt-BR', {
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(value.toNumber());

const ROW =
  'flex w-full items-center gap-3.5 text-left transition-opacity duration-150 active:opacity-60 focus-visible:outline-2 focus-visible:outline-foreground';

function CardRow({
  card,
  detail,
  amount,
  limit,
  onOpen,
}: {
  card: PaymentCard;
  detail: ReactNode;
  amount?: string;
  limit?: CardLimit;
  onOpen: (account: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(card.account)}
      className={`${ROW} min-h-[4.75rem] py-3.5`}
    >
      <PaymentCardIcon bankId={card.bank_id} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.9375rem] font-medium">
          <CardName account={card.account} />
        </span>
        <span className="mt-0.5 block text-[0.8125rem] text-muted-foreground">
          {detail}
        </span>
      </span>
      <span className="shrink-0 text-right tabular-nums">
        {amount !== undefined && (
          <span className="block text-[1.0625rem] font-semibold tracking-tight">
            <Private>{money(amount)}</Private>
          </span>
        )}
        {limit?.credit_limit != null && limit.available_limit != null && (
          <span className="mt-0.5 block text-[0.8125rem] text-muted-foreground">
            <Private>{money(limit.available_limit)}</Private> livres
          </span>
        )}
      </span>
    </button>
  );
}

export function InvoiceOverview({
  cards,
  pending,
  limits,
  onOpen,
}: {
  cards: CreditCardInvoices[];
  pending: PaymentCard[];
  limits: CardLimit[];
  onOpen: (account: string) => void;
}) {
  const cardName = useCardName();
  const today = saoDate(new Date());
  // Sempre da maior fatura atual para a menor.
  const sorted = [...cards].sort((a, b) =>
    new Decimal(b.current.balance).comparedTo(a.current.balance),
  );
  const months = useMemo(() => openByMonth(cards), [cards]);
  const purchases = useMemo(
    () => latestPurchases(cards, today),
    [cards, today],
  );
  const highest = Decimal.max(1, ...months.map((month) => month.total));
  const limitOf = (account: string) =>
    limits.find((item) => item.account === account);

  return (
    <div className="grid grid-cols-1 gap-9">
      <section aria-label="Faturas" className="divide-y border-y">
        {sorted.map(({ card, current }) => (
          <CardRow
            key={card.account}
            card={card}
            detail={
              current.settled ? (
                <PaidMark />
              ) : (
                `${current.closing <= today ? 'Fechada, vence' : 'Vence'} ${dayMonth(current.due)}`
              )
            }
            amount={shownAmount(current)}
            limit={limitOf(card.account)}
            onOpen={onOpen}
          />
        ))}
        {pending.map((card) => (
          <CardRow
            key={card.account}
            card={card}
            detail="Sem fatura ainda"
            limit={limitOf(card.account)}
            onOpen={onOpen}
          />
        ))}
      </section>

      {/* Com um mês só, repetiria o total do topo. */}
      {months.length > 1 && (
        <section>
          <h2 className="text-[0.9375rem] font-semibold">
            Quanto vence em cada mês
          </h2>
          <ol className="mt-4 grid grid-flow-col auto-cols-[minmax(0,5rem)] gap-2.5">
            {months.map((month, index) => (
              <li key={month.month} className="min-w-0 text-center">
                <span className="flex h-24 items-end" aria-hidden="true">
                  <span
                    className={`block w-full rounded-lg ${
                      index === 0 ? 'bg-foreground' : 'bg-foreground/15'
                    }`}
                    style={{
                      height: `${Math.max(6, month.total.div(highest).times(100).toNumber())}%`,
                    }}
                  />
                </span>
                <span className="mt-2 block text-xs font-medium tabular-nums">
                  <span className="sr-only">
                    {monthLong(`${month.month}-01`)}:{' '}
                  </span>
                  <Private>{shortAmount(month.total)}</Private>
                </span>
                <span
                  aria-hidden="true"
                  className="mt-0.5 block text-xs text-muted-foreground"
                >
                  {monthShort(`${month.month}-01`)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {purchases.length > 0 && (
        <section>
          <h2 className="text-[0.9375rem] font-semibold">Últimas compras</h2>
          <div className="mt-1 divide-y divide-border/60">
            {purchases.map(({ entry, card, day }) => (
              <button
                key={entry.id}
                type="button"
                aria-label={`${entry.description}: abrir a fatura de ${cardName(card.account)}`}
                onClick={() => onOpen(card.account)}
                className={`${ROW} min-h-14 py-3`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9375rem]">
                    {entry.description}
                  </span>
                  <span className="mt-0.5 block truncate text-[0.8125rem] text-muted-foreground">
                    {day === today ? 'Hoje' : dayMonth(day)} ·{' '}
                    {cardName(card.account)}
                    {entry.installment_number && entry.installment_total
                      ? ` · ${entry.installment_number}/${entry.installment_total}`
                      : ''}
                    {entry.excluded_from_totals ? ' · fora das contas' : ''}
                  </span>
                </span>
                <span className="shrink-0 text-[0.9375rem] font-medium tabular-nums">
                  <Private>{money(entry.amount)}</Private>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
