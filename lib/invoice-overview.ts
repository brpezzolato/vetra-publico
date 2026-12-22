import Decimal from 'decimal.js';
import type { CreditCardInvoices } from './card-invoices';
import { saoDate } from './expense-insights';
import type { FinancialEntry } from './financial-tracker';
import type { PaymentCard } from './payment-cards';
import { refundedPurchases } from './refund-pairing';

/** O que falta pagar por mês de vencimento, da fatura atual em diante. */
export function openByMonth(cards: CreditCardInvoices[], limit = 6) {
  const months = new Map<string, Decimal>();
  for (const { current, invoices } of cards)
    for (const invoice of invoices) {
      if (invoice.due < current.due || new Decimal(invoice.balance).lte(0))
        continue;
      const month = invoice.due.slice(0, 7);
      months.set(
        month,
        (months.get(month) ?? new Decimal(0)).plus(invoice.balance),
      );
    }
  return [...months]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([month, total]) => ({ month, total }));
}

/**
 * As compras mais novas de todos os cartões. Fora: parcela prevista ou
 * futura e compra estornada. Da mesma compra parcelada, só uma linha.
 */
export function latestPurchases(
  cards: CreditCardInvoices[],
  today: string,
  limit = 5,
): { entry: FinancialEntry; card: PaymentCard; day: string }[] {
  const seen = new Set<string>();
  return cards
    .flatMap(({ card, invoices }) => {
      const refunded = refundedPurchases(
        invoices.flatMap((invoice) => [
          ...invoice.entries,
          ...(invoice.refunds ?? []),
        ]),
      );
      return invoices
        .flatMap((invoice) => invoice.entries)
        .filter(
          (entry) =>
            entry.entry_type === 'expense' &&
            !entry.projected &&
            !refunded.has(entry.id),
        )
        .map((entry) => ({ entry, card, day: saoDate(entry.occurred_at) }));
    })
    .filter((item) => item.day <= today)
    .sort((a, b) => b.entry.occurred_at.localeCompare(a.entry.occurred_at))
    .filter(({ entry }) => {
      const key = entry.installment_group_id ?? entry.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}
