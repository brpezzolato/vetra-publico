import Decimal from 'decimal.js';
import {
  buildCreditCardInvoices,
  type CardInvoicePayment,
  type CardLimitInfo,
} from './card-invoices';
import { saoDate, type CardCycle } from './expense-insights';
import type { FinancialEntry } from './financial-tracker';
import { isCreditCard, type PaymentCard } from './payment-cards';

/** Dia em que a fatura abre: o seguinte ao fechamento (32 → 1). */
export const openingDay = (closingDay: number) =>
  closingDay >= 31 ? 1 : closingDay + 1;

/**
 * Limite livre de cada cartão: o limite informado menos tudo o que falta
 * pagar (fatura aberta, fechada não paga e parcelas futuras).
 */
export function manualCardLimits(
  {
    entries,
    cards,
    cycles,
    payments = [],
  }: {
    entries: FinancialEntry[];
    cards: PaymentCard[];
    cycles: CardCycle[];
    payments?: CardInvoicePayment[];
  },
  referenceDate = saoDate(new Date()),
): CardLimitInfo[] {
  return cards
    .filter((card) => isCreditCard(card) && card.credit_limit != null)
    .map((card) => {
      const [built] = buildCreditCardInvoices(
        entries,
        [card],
        cycles,
        referenceDate,
        payments,
      );
      const owed = (built?.invoices ?? []).reduce(
        (sum, invoice) => sum.plus(invoice.balance),
        new Decimal(0),
      );
      const limit = new Decimal(card.credit_limit!);
      return {
        account: card.account,
        credit_limit: limit.toFixed(2),
        available_limit: limit.minus(owed).toFixed(2),
      };
    });
}

/** Um nome livre: "Nubank", "Nubank 2"… (o nome é único entre contas e cartões). */
export function freeName(base: string, cards: { account: string }[]) {
  const taken = new Set(cards.map((card) => card.account));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}
