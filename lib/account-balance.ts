import Decimal from 'decimal.js';
import type { CardInvoicePayment } from './card-invoices';
import type { FinancialEntry } from './financial-tracker';
import type { PaymentCard } from './payment-cards';

/** Dinheiro da pessoa mudando de lugar: não é gasto nem renda. */
export type AccountTransfer = {
  id: string;
  user_id: string;
  from_account: string;
  to_account: string;
  amount: number | string;
  occurred_at: string;
  created_at: string;
};

/** Aporte ou retirada de cofrinho feito a partir de uma conta. */
export type VaultMovement = {
  id: string;
  kind: 'deposit' | 'withdrawal' | 'adjustment';
  amount: number | string;
  occurred_at: string;
  account?: string | null;
};

export type AccountInputs = {
  entries: Pick<
    FinancialEntry,
    | 'id'
    | 'account'
    | 'entry_type'
    | 'amount'
    | 'full_amount'
    | 'occurred_at'
    | 'description'
    | 'category'
  >[];
  transfers: AccountTransfer[];
  payments: Pick<
    CardInvoicePayment,
    'id' | 'account' | 'amount' | 'paid_at' | 'paid_from'
  >[];
  vaultMovements: VaultMovement[];
};

export type AccountMovement = {
  id: string;
  at: string;
  /** Positivo entra, negativo sai. */
  amount: Decimal;
  description: string;
  category: string | null;
  kind: 'entry' | 'transfer' | 'invoice' | 'vault';
};

/** Tudo o que mexeu numa conta, do mais novo para o mais antigo. */
export function accountMovements(
  account: string,
  { entries, transfers, payments, vaultMovements }: AccountInputs,
  /** Nome de exibição da outra conta (apelido). */
  cardName = (name: string) => name,
): AccountMovement[] {
  const rows: AccountMovement[] = [];
  for (const entry of entries)
    if (entry.account === account)
      rows.push({
        id: entry.id,
        at: entry.occurred_at,
        // Compra dividida: da conta saiu o valor cheio.
        amount: new Decimal(entry.full_amount ?? entry.amount).times(
          entry.entry_type === 'income' ? 1 : -1,
        ),
        description: entry.description,
        category: entry.category,
        kind: 'entry',
      });
  for (const item of transfers) {
    if (item.from_account === account)
      rows.push({
        id: `${item.id}:out`,
        at: item.occurred_at,
        amount: new Decimal(item.amount).negated(),
        description: `Transferência para ${cardName(item.to_account)}`,
        category: null,
        kind: 'transfer',
      });
    if (item.to_account === account)
      rows.push({
        id: `${item.id}:in`,
        at: item.occurred_at,
        amount: new Decimal(item.amount),
        description: `Transferência de ${cardName(item.from_account)}`,
        category: null,
        kind: 'transfer',
      });
  }
  for (const payment of payments)
    if (payment.paid_from === account)
      rows.push({
        id: payment.id,
        at: payment.paid_at,
        amount: new Decimal(payment.amount).negated(),
        description: `Fatura ${cardName(payment.account)}`,
        category: null,
        kind: 'invoice',
      });
  for (const movement of vaultMovements)
    if (movement.account === account && movement.kind !== 'adjustment')
      rows.push({
        id: movement.id,
        at: movement.occurred_at,
        amount: new Decimal(movement.amount).times(
          movement.kind === 'withdrawal' ? 1 : -1,
        ),
        description:
          movement.kind === 'withdrawal'
            ? 'Retirada do cofrinho'
            : 'Guardado no cofrinho',
        category: null,
        kind: 'vault',
      });
  return rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** Folga para o relógio do celular adiantado em relação ao servidor. */
const CLOCK_SLACK_MS = 5 * 60_000;

/**
 * Saldo de agora: o que a pessoa informou, mais o que entrou e menos o que
 * saiu desde aquele instante. O que é de antes já estava no saldo informado; o
 * que tem data futura só conta quando chegar o dia.
 */
export function accountBalance(
  account: PaymentCard,
  inputs: AccountInputs,
  now = new Date(),
): Decimal {
  const since = account.opening_at ? Date.parse(account.opening_at) : 0;
  return accountMovements(account.account, inputs).reduce(
    (sum, movement) => {
      const at = Date.parse(movement.at);
      return at >= since && at <= now.getTime() + CLOCK_SLACK_MS
        ? sum.plus(movement.amount)
        : sum;
    },
    new Decimal(account.opening_balance ?? 0),
  );
}
