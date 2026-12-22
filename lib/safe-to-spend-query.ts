import type { SupabaseClient } from '@supabase/supabase-js';
import { isBenefit } from './benefits';
import { spentByDayOf, type AllowanceDay } from './daily-allowance';
import { saoDate, type RecurringExpense } from './expense-insights';
import type { FinancialEntry } from './financial-tracker';
import type { PaymentCard } from './payment-cards';
import { allRows } from './supabase/all-rows';

/**
 * Entradas do "Posso gastar hoje?" além da barra: assinaturas, gasto por dia
 * e valores guardados. A conta roda na tela.
 */
export async function loadSafeToSpendInputs(
  client: SupabaseClient,
  userId: string,
): Promise<{
  subscriptions: RecurringExpense[];
  /** yyyy-mm-dd → gasto do dia (parte do usuário, sem "fora das contas"). */
  spentByDay: Record<string, string>;
  allowances: AllowanceDay[];
}> {
  // Os dias no azul contam desde o começo: todos os valores do dia guardados,
  // e os gastos a partir do primeiro deles.
  const [{ data: allowances }, { data: cards }] = await Promise.all([
    client
      .from('daily_allowances')
      .select('day, allowance, benefit_allowance')
      .eq('user_id', userId)
      .order('day'),
    client.from('payment_cards').select('*').eq('user_id', userId),
  ]);
  // O benefício tem o seu próprio valor do dia (lib/benefit-cycle.ts).
  const benefits = new Set(
    ((cards ?? []) as PaymentCard[])
      .filter(isBenefit)
      .map((card) => card.account),
  );
  const free = (row: { account: string }) => !benefits.has(row.account);
  const since =
    (allowances?.[0]?.day as string | undefined) ?? saoDate(new Date());
  const [{ data: subscriptions }, entries] = await Promise.all([
    client
      .from('recurring_expenses')
      .select(
        'id, merchant, account, amount, next_date, billing_day, active, paid_by_me, frequency',
      )
      .eq('user_id', userId)
      .eq('active', true),
    allRows<FinancialEntry>((from, to) =>
      client
        .from('financial_entries')
        .select(
          'account, entry_type, amount, occurred_at, split_share, excluded_from_totals, excluded_from_daily, installment_group_id, installment_total',
        )
        .eq('user_id', userId)
        .eq('entry_type', 'expense')
        .eq('excluded_from_totals', false)
        .gte('occurred_at', `${since}T00:00:00-03:00`)
        .order('occurred_at')
        .order('id')
        .range(from, to)
        .overrideTypes<FinancialEntry[], { merge: false }>(),
    ),
  ]);
  const spent = spentByDayOf(entries.filter(free));
  return {
    subscriptions: ((subscriptions ?? []) as RecurringExpense[]).filter(free),
    spentByDay: Object.fromEntries(
      Object.entries(spent).map(([day, value]) => [day, value.toFixed(2)]),
    ),
    allowances: (allowances ?? []) as AllowanceDay[],
  };
}
