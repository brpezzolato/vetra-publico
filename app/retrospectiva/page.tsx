import { pageUser } from '@/lib/supabase/page-user';
import { redirect } from 'next/navigation';
import { MonthlyRecapView } from '@/components/monthly-recap-view';
import { loadFinancialEntries } from '@/lib/financial-entries-query';
import type { FinancialEntry } from '@/lib/financial-tracker';
import { isBenefit } from '@/lib/benefits';
import type { AllowanceDay } from '@/lib/daily-allowance';
import { createClient } from '@/lib/supabase/server';

export default async function RecapPage() {
  const supabase = await createClient();
  const user = await pageUser(supabase);
  if (!user) redirect('/auth');
  const [entries, allowances, cards] = await Promise.all([
    loadFinancialEntries(supabase),
    // Os valores do dia do "Hoje você pode", para a sequência no azul.
    supabase
      .from('daily_allowances')
      .select('day, allowance, benefit_allowance'),
    supabase.from('payment_cards').select('account, benefit'),
  ]);
  return (
    <MonthlyRecapView
      entries={(entries.data ?? []) as FinancialEntry[]}
      allowances={(allowances.data ?? []) as AllowanceDay[]}
      benefitAccounts={(cards.data ?? [])
        .filter(isBenefit)
        .map((card) => card.account as string)}
    />
  );
}
