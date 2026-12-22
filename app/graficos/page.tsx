import { pageUser } from '@/lib/supabase/page-user';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { loadFinancialEntries } from '@/lib/financial-entries-query';
import type { FinancialEntry } from '@/lib/financial-tracker';
import type { PaymentCard } from '@/lib/payment-cards';
import { FinancialVisualizations } from '@/components/financial-visualizations';

export default async function ChartsPage() {
  const supabase = await createClient();
  const user = await pageUser(supabase);
  if (!user) redirect('/auth');
  const [entries, cards] = await Promise.all([
    loadFinancialEntries(supabase),
    supabase.from('payment_cards').select('*').order('account'),
  ]);
  return (
    <FinancialVisualizations
      entries={(entries.data ?? []) as FinancialEntry[]}
      cards={(cards.data ?? []) as PaymentCard[]}
    />
  );
}
