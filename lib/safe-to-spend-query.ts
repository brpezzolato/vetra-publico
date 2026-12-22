import type { SupabaseClient } from '@supabase/supabase-js';
import { spentByDayOf, type AllowanceDay } from './daily-allowance';
import { saoDate, type RecurringExpense } from './expense-insights';
import type { FinancialEntry } from './financial-tracker';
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
  const { data: allowances } = await client
    .from('daily_allowances')
    .select('day, allowance')
    .eq('user_id', userId)
    .order('day');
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
          'entry_type, amount, occurred_at, split_share, excluded_from_totals, excluded_from_daily, installment_group_id, installment_total',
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
  const spent = spentByDayOf(entries);
  return {
    subscriptions: (subscriptions ?? []) as RecurringExpense[],
    spentByDay: Object.fromEntries(
      Object.entries(spent).map(([day, value]) => [day, value.toFixed(2)]),
    ),
    allowances: (allowances ?? []) as AllowanceDay[],
  };
}
