import { pageUser } from '@/lib/supabase/page-user';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { FinancialTracker } from '@/components/financial-tracker';
import type { PaymentCard } from '@/lib/payment-cards';

export default async function SettingsPage() {
  const db = await createClient();
  const user = await pageUser(db);
  if (!user) redirect('/auth');
  const cards = await db.from('payment_cards').select('*').order('account');
  return (
    <FinancialTracker
      userId={user.id}
      initialCards={(cards.data ?? []) as PaymentCard[]}
      initialError={
        cards.error ? 'Não foi possível carregar os seus bancos.' : ''
      }
    />
  );
}
