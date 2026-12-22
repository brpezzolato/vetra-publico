import { accountBalance } from '@/lib/account-balance';
import { loadAccountInputs, oldestOpening } from '@/lib/accounts-query';
import { isBenefit, isMoneyAccount } from '@/lib/benefits';
import { loadCardInvoiceInputs } from '@/lib/card-invoices-query';
import { errorResponse } from '@/lib/http-security';
import { isAccount, type PaymentCard } from '@/lib/payment-cards';
import { loadSafeToSpendInputs } from '@/lib/safe-to-spend-query';
import { securitySession } from '@/lib/security-server';

/** Saldos, limites e o que a home precisa para "quanto ainda dá para gastar". */
export async function GET() {
  try {
    const { db, user } = await securitySession();
    const [cards, excluded, invoices, plan] = await Promise.all([
      db
        .from('payment_cards')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at'),
      db
        .from('spending_room_exclusions')
        .select('kind, key')
        .eq('user_id', user.id),
      loadCardInvoiceInputs(db, { userId: user.id }),
      loadSafeToSpendInputs(db, user.id),
    ]);
    const failure = cards.error?.message ?? invoices.error;
    if (failure) throw new Error(failure);
    const all = (cards.data ?? []) as PaymentCard[];
    const accounts = all.filter(isAccount);
    const inputs = await loadAccountInputs(
      db,
      user.id,
      accounts,
      oldestOpening(accounts),
    );
    const now = new Date();
    return Response.json(
      {
        accounts: accounts.filter(isMoneyAccount).map((account) => ({
          key: account.account,
          bank: account.bank_id,
          balance: accountBalance(account, inputs, now).toNumber(),
        })),
        benefits: accounts.filter(isBenefit).map((account) => ({
          key: account.account,
          bank: account.bank_id,
          type: account.benefit,
          balance: accountBalance(account, inputs, now).toNumber(),
        })),
        cards: (invoices.data?.limits ?? []).map((limit) => ({
          key: limit.account,
          bank:
            all.find((card) => card.account === limit.account)?.bank_id ??
            'other',
          limit: Number(limit.credit_limit),
          available: Number(limit.available_limit),
        })),
        registered: all.filter((card) => !isBenefit(card)).length,
        excluded: excluded.data ?? [],
        plan,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
