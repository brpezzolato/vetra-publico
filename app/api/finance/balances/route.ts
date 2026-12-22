import { accountBalance } from '@/lib/account-balance';
import { loadAccountInputs, oldestOpening } from '@/lib/accounts-query';
import {
  benefitBalances,
  DEPOSIT_PREF,
  type DepositChoices,
} from '@/lib/benefit-cycle';
import { isBenefit, isMoneyAccount } from '@/lib/benefits';
import { spentByDayOf } from '@/lib/daily-allowance';
import { saoDate } from '@/lib/expense-insights';
import type { FinancialEntry } from '@/lib/financial-tracker';
import { allRows } from '@/lib/supabase/all-rows';
import { loadCardInvoiceInputs } from '@/lib/card-invoices-query';
import { errorResponse } from '@/lib/http-security';
import { isAccount, type PaymentCard } from '@/lib/payment-cards';
import { loadSafeToSpendInputs } from '@/lib/safe-to-spend-query';
import { securitySession } from '@/lib/security-server';

/** Saldos, limites e o que a home precisa para "quanto ainda dá para gastar". */
export async function GET() {
  try {
    const { db, user } = await securitySession();
    const [cards, excluded, invoices, plan, choices] = await Promise.all([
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
      // O próximo depósito escolhido à mão na tela de Benefícios.
      db
        .from('user_preferences')
        .select('value')
        .eq('user_id', user.id)
        .eq('key', DEPOSIT_PREF)
        .maybeSingle(),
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
    const benefitCards = accounts.filter(isBenefit);
    // O histórico inteiro: a data do próximo depósito sai de todos eles.
    const benefitEntries = benefitCards.length
      ? (
          await allRows<FinancialEntry>((from, to) =>
            db
              .from('financial_entries')
              .select('*')
              .eq('user_id', user.id)
              .in(
                'account',
                benefitCards.map((card) => card.account),
              )
              .order('occurred_at')
              .order('id')
              .range(from, to),
          )
        ).filter((entry) => Date.parse(entry.occurred_at) <= now.getTime())
      : [];
    return Response.json(
      {
        accounts: accounts.filter(isMoneyAccount).map((account) => ({
          key: account.account,
          bank: account.bank_id,
          balance: accountBalance(account, inputs, now).toNumber(),
        })),
        benefits: benefitBalances({
          benefits: benefitCards.map((card) => ({
            card,
            balance: accountBalance(card, inputs, now),
          })),
          entries: benefitEntries,
          choices: choices.data?.value as DepositChoices | undefined,
          today: saoDate(now),
        }).map((benefit) => ({
          ...benefit,
          spentByDay: Object.fromEntries(
            Object.entries(
              spentByDayOf(
                benefitEntries.filter((entry) => entry.account === benefit.key),
              ),
            ).map(([day, value]) => [day, value.toFixed(2)]),
          ),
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
