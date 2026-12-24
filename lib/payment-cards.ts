import {
  BANKS,
  BENEFIT_BRANDS,
  isBankId,
  suggestedBank,
  type BankId,
} from './banks';
import type { BenefitType } from './benefits';

export type CardBankId = BankId;
export type PaymentMethodId = CardBankId | 'pix';

/**
 * Tudo com que se paga: cartão de crédito (`credit`) ou conta (`account`:
 * débito, Pix, carteira, vale). As duas moram na mesma tabela
 * (`payment_cards`), com nome único por pessoa: é o nome que vai em
 * `financial_entries.account`.
 */
export type PaymentCard = {
  user_id: string;
  account: string;
  bank_id: CardBankId;
  /** Só para exibição (lib/card-nicknames.ts); a chave é `account`. */
  nickname?: string | null;
  kind: 'credit' | 'account';
  /** Vale-refeição e afins (lib/benefits.ts); vazio na conta comum. */
  benefit?: BenefitType | null;
  /** Aparece nas faturas (Faturas, calendário, página do banco). */
  show_in_invoices?: boolean;
  /** Limite informado pela pessoa (só cartão). */
  credit_limit?: number | string | null;
  /** Saldo informado e o instante em que valia (só conta; lib/account-balance.ts). */
  opening_balance?: number | string | null;
  opening_at?: string | null;
  created_at: string;
  updated_at: string;
};

export const isCreditCard = (card: Pick<PaymentCard, 'kind'>) =>
  card.kind === 'credit';
export const isAccount = (card: Pick<PaymentCard, 'kind'>) =>
  card.kind === 'account';

export function resolveCardBank(
  account: string,
  cards: PaymentCard[],
): CardBankId {
  const saved = cards.find((card) => card.account === account.trim());
  if (saved) return isBankId(saved.bank_id) ? saved.bank_id : 'other';
  return suggestedBank(account);
}

export function resolvePaymentMethod(
  account: string,
  cards: PaymentCard[],
): PaymentMethodId {
  return account.trim().toLocaleLowerCase('pt-BR') === 'pix'
    ? 'pix'
    : resolveCardBank(account, cards);
}

export function cardAccounts(accounts: string[], cards: PaymentCard[]) {
  const cleaned = accounts
    .map((value) => value.trim())
    .filter((value) => value && value !== 'Não informada');
  const usage = new Map<string, { count: number; recent: number }>();
  cleaned.forEach((account, index) => {
    const current = usage.get(account);
    usage.set(account, {
      count: (current?.count ?? 0) + 1,
      recent: current?.recent ?? index,
    });
  });
  const registeredOrder = new Map(
    cards.map((card, index) => [card.account.trim(), index]),
  );
  return [...new Set([...cleaned, ...registeredOrder.keys()])].sort((a, b) => {
    const aUsage = usage.get(a);
    const bUsage = usage.get(b);
    return (
      (bUsage?.count ?? 0) - (aUsage?.count ?? 0) ||
      (aUsage?.recent ?? Number.MAX_SAFE_INTEGER) -
        (bUsage?.recent ?? Number.MAX_SAFE_INTEGER) ||
      (registeredOrder.get(a) ?? Number.MAX_SAFE_INTEGER) -
        (registeredOrder.get(b) ?? Number.MAX_SAFE_INTEGER)
    );
  });
}

export function sortPaymentCardsByUsage(
  cards: PaymentCard[],
  accounts: string[],
) {
  const orderedAccounts = cardAccounts(accounts, cards);
  const order = new Map(
    orderedAccounts.map((account, index) => [account, index]),
  );
  return cards
    .map((card, index) => ({ card, index }))
    .sort(
      (a, b) =>
        (order.get(a.card.account.trim()) ?? Number.MAX_SAFE_INTEGER) -
          (order.get(b.card.account.trim()) ?? Number.MAX_SAFE_INTEGER) ||
        a.index - b.index,
    )
    .map(({ card }) => card);
}

/**
 * Brand colour per payment method, shared so every screen paints a method
 * the same way. Includes `other` and Pix.
 */
export const PAYMENT_METHOD_COLOUR = {
  ...Object.fromEntries(
    [...BANKS, ...BENEFIT_BRANDS].map((brand) => [brand.id, brand.color]),
  ),
  pix: '#32bcad',
  other: 'var(--muted-foreground)',
} as Record<PaymentMethodId, string>;
