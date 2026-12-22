import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AccountInputs,
  AccountTransfer,
  VaultMovement,
} from './account-balance';
import { isAccount, type PaymentCard } from './payment-cards';
import { allRows } from './supabase/all-rows';

/**
 * Tudo o que mexe nas contas desde `since` (lib/account-balance.ts). Só lê o
 * que é de conta: compra no cartão não toca em saldo.
 */
export async function loadAccountInputs(
  client: SupabaseClient,
  userId: string,
  accounts: PaymentCard[],
  since: string,
): Promise<AccountInputs> {
  const names = accounts.filter(isAccount).map((card) => card.account);
  if (!names.length)
    return { entries: [], transfers: [], payments: [], vaultMovements: [] };
  const [entries, transfers, payments, vaultMovements] = await Promise.all([
    allRows<AccountInputs['entries'][number]>((from, to) =>
      client
        .from('financial_entries')
        .select(
          'id, account, entry_type, amount, occurred_at, description, category, excluded_from_totals',
        )
        .eq('user_id', userId)
        .in('account', names)
        .gte('occurred_at', since)
        .order('occurred_at')
        .order('id')
        .range(from, to),
    ),
    allRows<AccountTransfer>((from, to) =>
      client
        .from('account_transfers')
        .select('*')
        .eq('user_id', userId)
        .gte('occurred_at', since)
        .order('occurred_at')
        .order('id')
        .range(from, to),
    ),
    allRows<AccountInputs['payments'][number]>((from, to) =>
      client
        .from('card_invoice_payments')
        .select('id, account, amount, paid_at, paid_from')
        .eq('user_id', userId)
        .in('paid_from', names)
        .gte('paid_at', since)
        .order('paid_at')
        .order('id')
        .range(from, to),
    ),
    allRows<VaultMovement>((from, to) =>
      client
        .from('transactions')
        .select('id, kind, amount, occurred_at, account')
        .eq('user_id', userId)
        .in('account', names)
        .gte('occurred_at', since)
        .order('occurred_at')
        .order('id')
        .range(from, to),
    ),
  ]);
  return { entries, transfers, payments, vaultMovements };
}

/** O saldo informado mais antigo: antes dele nada muda o saldo de ninguém. */
export const oldestOpening = (accounts: PaymentCard[]) =>
  accounts
    .map((card) => card.opening_at)
    .filter((value): value is string => !!value)
    .sort((a, b) => Date.parse(a) - Date.parse(b))[0] ??
  new Date().toISOString();
