import type { SupabaseClient } from '@supabase/supabase-js';
import { accountBalance, accountMovements } from './account-balance';
import { displayCardName, nicknamesOf } from './card-nicknames';
import { loadAccountInputs } from './accounts-query';
import type { BankDetail, BankTransaction } from './bank-detail';
import type { BankId } from './banks';
import { buildCreditCardInvoices } from './card-invoices';
import { loadCardInvoiceInputs } from './card-invoices-query';
import { fetchCdiRates } from './cdi-server';
import { bankIdOf } from './domain';
import { saoDate } from './expense-insights';
import { isAccount, type PaymentCard } from './payment-cards';
import { calculatePortfolio } from './portfolio';
import { normalizedBank, type BankWithRelations } from './vault-shape';
import { shownOn } from './vault-visibility';

const KIND = {
  entry: null,
  transfer: 'Transferência',
  invoice: 'Fatura',
  vault: 'Cofrinho',
} as const;

/** Os cartões do banco, somados, e a fatura que vence primeiro. */
async function cardSummary(
  client: SupabaseClient,
  userId: string,
  accounts: string[],
): Promise<BankDetail['card']> {
  if (!accounts.length) return null;
  const { data } = await loadCardInvoiceInputs(client, { userId, accounts });
  if (!data) return null;
  const invoices = buildCreditCardInvoices(
    data.entries,
    data.cards,
    data.cycles,
    undefined,
    data.payments,
    data.bills,
    data.limits,
  )
    .map((card) => card.current)
    .filter((invoice) => Number(invoice.balance) > 0)
    .sort((a, b) => a.due.localeCompare(b.due));
  const next = invoices[0];
  const total = (key: 'credit_limit' | 'available_limit') =>
    data.limits.length
      ? data.limits.reduce((sum, item) => sum + Number(item[key] ?? 0), 0)
      : null;
  return {
    limit: total('credit_limit'),
    available: total('available_limit'),
    bill: next
      ? {
          dueDate: next.due,
          total: Number(next.balance),
          closingDate: next.closing,
        }
      : null,
  };
}

/** Os cofrinhos do banco e quanto há neles hoje. */
async function vaultSummary(
  client: SupabaseClient,
  userId: string,
  bank: BankId,
): Promise<BankDetail['vaults']> {
  const { data } = await client
    .from('piggy_banks')
    .select('*, transactions(*), balance_snapshots(*), bank_earning_credits(*)')
    .eq('user_id', userId)
    .is('archived_at', null);
  const vaults = ((data ?? []) as BankWithRelations[])
    .map(normalizedBank)
    .filter(
      (vault) => bankIdOf(vault.bank) === bank && shownOn(vault, 'vaults'),
    );
  if (!vaults.length) return { count: 0, total: 0 };
  const { rates } = await fetchCdiRates();
  return {
    count: vaults.length,
    total: calculatePortfolio(vaults, rates).netBalance.toNumber(),
  };
}

/**
 * Extrato de uma conta: saldo de agora, o que entrou e saiu, e o que a pessoa
 * tem no mesmo banco. `name` vazio: a primeira conta daquele banco.
 */
export async function loadBankDetail(
  client: SupabaseClient,
  userId: string,
  { bank, name }: { bank: BankId; name: string | null },
  days: number,
): Promise<BankDetail | null> {
  const { data, error } = await client
    .from('payment_cards')
    .select('*')
    .eq('user_id', userId)
    .order('created_at');
  if (error) throw new Error(error.message);
  const all = (data ?? []) as PaymentCard[];
  // A fatura e a transferência citam contas de outros bancos pelo apelido.
  const nicknames = nicknamesOf(all);
  const cards = all.filter((card) => card.bank_id === bank);
  const account = cards.find(
    (card) => isAccount(card) && (!name || card.account === name),
  );
  if (!account) return null;

  const now = new Date();
  const from = saoDate(new Date(now.getTime() - days * 86_400_000));
  const opening = account.opening_at ?? now.toISOString();
  const start = `${from}T00:00:00-03:00`;
  const since = Date.parse(opening) < Date.parse(start) ? opening : start;
  // Fora do acervo ("Outro") cada conta é um lugar diferente: nada a somar.
  const known = bank !== 'other';
  const [inputs, card, vaults] = await Promise.all([
    loadAccountInputs(client, userId, [account], since),
    known
      ? cardSummary(
          client,
          userId,
          cards.filter((item) => !isAccount(item)).map((item) => item.account),
        )
      : null,
    // Sem o CDI não dá para somar os cofrinhos; o extrato abre assim mesmo.
    known
      ? vaultSummary(client, userId, bank).catch(() => ({ count: 0, total: 0 }))
      : { count: 0, total: 0 },
  ]);
  const excluded = new Set(
    (inputs.entries as { id: string; excluded_from_totals?: boolean }[])
      .filter((entry) => entry.excluded_from_totals)
      .map((entry) => entry.id),
  );
  return {
    bank,
    account: account.account,
    benefit: account.benefit ?? null,
    balance: accountBalance(account, inputs, now).toNumber(),
    openingAt: opening,
    days,
    transactions: accountMovements(account.account, inputs, (name) =>
      displayCardName(name, nicknames),
    )
      .filter(
        (movement) =>
          Date.parse(movement.at) >= Date.parse(start) &&
          Date.parse(movement.at) <= now.getTime(),
      )
      .map((movement): BankTransaction => {
        const amount = movement.amount.toNumber();
        return {
          id: movement.id,
          date: saoDate(movement.at),
          at: movement.at,
          amount,
          description: movement.description,
          kind: KIND[movement.kind],
          category:
            movement.kind === 'invoice'
              ? 'Fatura do cartão'
              : movement.category,
          flow:
            movement.kind === 'transfer' || movement.kind === 'vault'
              ? 'internal'
              : 'external',
          source: movement.kind,
          ...(excluded.has(movement.id) ? { excluded: true } : {}),
        };
      }),
    card,
    vaults,
  };
}
