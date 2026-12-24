'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Decimal from 'decimal.js';
import { CreditCard } from 'lucide-react';
import { AppHeader } from '@/components/app-header';
import { NavigationBackButton } from '@/components/navigation-back-button';
import Link from '@/components/navigation-link';
import { InvoicePayment } from '@/components/invoice-payment';
import { InvoiceOverview } from '@/components/invoice-overview';
import { CardName } from '@/components/card-name';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { Button } from '@/components/ui/button';
import {
  buildCreditCardInvoices,
  ownBalance,
  type CardBill,
  type CardInvoicePayment,
} from '@/lib/card-invoices';
import { type CardCycle } from '@/lib/expense-insights';
import type { FinancialEntry } from '@/lib/financial-tracker';
import { sortPaymentCardsByUsage, type PaymentCard } from '@/lib/payment-cards';
import { Private } from '@/components/private-value';
import { money } from '@/lib/money';
import {
  dayMonth,
  type CardLimit,
  LimitBar,
  InvoiceHero,
  InvoiceHistory,
  InvoiceSummary,
  CategoryBreakdown,
  ExpenseList,
} from '@/components/invoice-parts';

// Faturas em blocos: painel (valor, datas, limite), histórico em barras que
// trocam a fatura, resumo e destaques, categorias e compras por dia.

/** Cartão com limite e sem fatura: o que a tela dele mostra. */
function PendingCardPanel({
  card,
  limit,
}: {
  card: PaymentCard;
  limit?: CardLimit;
}) {
  return (
    <section className="mb-8 grid gap-4 rounded-3xl border bg-card p-5 md:p-6">
      <span className="flex items-center gap-3">
        <PaymentCardIcon bankId={card.bank_id} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            <CardName account={card.account} />
          </span>
          <span className="block text-xs text-muted-foreground">
            Sem fatura ainda
          </span>
        </span>
      </span>
      <span className="text-xs leading-relaxed text-muted-foreground">
        As compras que você lançar neste cartão formam a fatura aqui.
      </span>
      <LimitBar limit={limit} bankId={card.bank_id} />
    </section>
  );
}

/**
 * Cartões das faturas na ordem da tela: por banco, na ordem do mais
 * usado, com os do mesmo banco juntos. `pending`: cartão com limite e sem fatura.
 */
export function useInvoiceCards({
  entries,
  cards,
  cycles,
  payments,
  bills,
  limits,
}: {
  entries: FinancialEntry[];
  cards: PaymentCard[];
  cycles: CardCycle[];
  payments: CardInvoicePayment[];
  bills: CardBill[];
  limits: CardLimit[];
}) {
  const sortedCards = useMemo(() => {
    const byUsage = sortPaymentCardsByUsage(
      cards,
      entries.map((entry) => entry.account),
    );
    const banks = [...new Set(byUsage.map((card) => card.bank_id))];
    return banks.flatMap((bank) =>
      byUsage.filter((card) => card.bank_id === bank),
    );
  }, [cards, entries]);
  const invoiceCards = useMemo(
    () =>
      buildCreditCardInvoices(
        entries,
        sortedCards,
        cycles,
        undefined,
        payments,
        bills,
        limits,
      ),
    [bills, cycles, entries, limits, payments, sortedCards],
  );
  const pendingCards = useMemo(
    () =>
      sortedCards.filter(
        (card) =>
          limits.some((item) => item.account === card.account) &&
          !invoiceCards.some((item) => item.card.account === card.account),
      ),
    [invoiceCards, limits, sortedCards],
  );
  return { invoiceCards, pendingCards };
}

export function InvoiceCenter({
  entries,
  cards,
  cycles,
  payments,
  accounts = [],
  bills = [],
  limits = [],
  initialAccount = 'all',
  initialError,
}: {
  entries: FinancialEntry[];
  cards: PaymentCard[];
  cycles: CardCycle[];
  payments: CardInvoicePayment[];
  /** Contas de onde sai o pagamento. */
  accounts?: PaymentCard[];
  bills?: CardBill[];
  limits?: CardLimit[];
  /** O cartão que a página abre escolhido; "all" é a visão de todas. */
  initialAccount?: string;
  initialError: string;
}) {
  const router = useRouter();
  const { invoiceCards, pendingCards } = useInvoiceCards({
    entries,
    cards,
    cycles,
    payments,
    bills,
    limits,
  });
  const [activeAccount, setActiveAccount] = useState(initialAccount);
  const [selectedDue, setSelectedDue] = useState('');
  const active = invoiceCards.find(
    ({ card }) => card.account === activeAccount,
  );
  const invoice = active
    ? (active.invoices.find((item) => item.due === selectedDue) ??
      active.current)
    : null;
  const limit = active
    ? limits.find((item) => item.account === active.card.account)
    : undefined;
  const openTotal = invoiceCards.reduce(
    (sum, item) => sum.plus(item.current.balance),
    new Decimal(0),
  );
  // O mesmo total sem as compras "fora das contas" em aberto (como em
  // /cobertura).
  const countedOpenTotal = invoiceCards.reduce(
    (sum, item) => sum.plus(ownBalance(item.current)),
    new Decimal(0),
  );
  const nextDue = invoiceCards.map((item) => item.current.due).sort()[0];
  const activePending = pendingCards.find(
    (card) => card.account === activeAccount,
  );
  const choose = (account: string) => {
    setActiveAccount(account);
    setSelectedDue('');
    // Trocar entre a lista e um cartão começa a tela do topo.
    window.scrollTo({ top: 0 });
  };

  return (
    <main className="min-h-dvh overflow-x-clip bg-background pb-[max(2rem,env(safe-area-inset-bottom))]">
      <AppHeader onRefresh={() => router.refresh()} />
      <div className="app-container min-w-0 max-w-3xl py-6 md:py-9">
        {/* Sem a fileira de bancos: com um
            cartão aberto, voltar leva à lista; aberto de fora, volta à
            página de onde veio. */}
        <NavigationBackButton
          className="mb-5"
          onBack={
            activeAccount !== 'all' && initialAccount === 'all'
              ? () => choose('all')
              : undefined
          }
        />
        {initialError && (
          <p className="mb-5 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm">
            Não foi possível carregar todas as informações das faturas.
          </p>
        )}

        {invoiceCards.length || pendingCards.length ? (
          <>
            {activePending ? (
              <PendingCardPanel
                card={activePending}
                limit={limits.find(
                  (item) => item.account === activePending.account,
                )}
              />
            ) : !active || !invoice ? (
              <>
                <section className="mb-7">
                  <p className="text-[0.9375rem] text-muted-foreground">
                    Faturas atuais
                  </p>
                  {/* O que conta nas contas em destaque; o total cobrado,
                      com o que está fora delas, embaixo. */}
                  <h1 className="mt-0.5 text-[2.5rem] leading-tight font-semibold tracking-tight tabular-nums">
                    <Private>{money(countedOpenTotal)}</Private>
                  </h1>
                  {nextDue && (
                    <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                      Próximo vencimento {dayMonth(nextDue)}
                    </p>
                  )}
                  {!countedOpenTotal.eq(openTotal) && (
                    <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                      <span className="font-medium text-foreground tabular-nums">
                        <Private>{money(openTotal)}</Private>
                      </span>{' '}
                      no total, com o que está fora das contas
                    </p>
                  )}
                </section>
                <InvoiceOverview
                  cards={invoiceCards}
                  pending={pendingCards}
                  limits={limits}
                  onOpen={choose}
                />
              </>
            ) : (
              <>
                <InvoiceHero
                  invoice={invoice}
                  invoices={active.invoices}
                  card={active.card}
                  limit={limit}
                />
                <InvoicePayment
                  invoice={invoice}
                  accounts={accounts}
                  onChanged={() => router.refresh()}
                />
                <InvoiceHistory
                  invoice={invoice}
                  invoices={active.invoices}
                  bankId={active.card.bank_id}
                  onChange={setSelectedDue}
                />
                <div
                  key={`${active.card.account}-${invoice.due}`}
                  className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200"
                >
                  <InvoiceSummary
                    invoice={invoice}
                    invoices={active.invoices}
                  />
                  <CategoryBreakdown
                    invoice={invoice}
                    bankId={active.card.bank_id}
                  />
                  <ExpenseList invoice={invoice} />
                </div>
              </>
            )}
          </>
        ) : (
          <section className="grid min-h-80 place-items-center text-center">
            <div>
              <CreditCard className="mx-auto size-8 text-muted-foreground" />
              <h2 className="mt-4 font-semibold">
                Nenhum cartão de crédito ainda
              </h2>
              <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">
                Adicione um cartão com o dia do vencimento e as compras viram
                fatura.
              </p>
              <Button
                variant="glass"
                className="mt-5"
                render={<Link href="/configuracoes?secao=bancos" />}
              >
                Adicionar cartão
              </Button>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
