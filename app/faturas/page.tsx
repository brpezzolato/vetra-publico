import { pageUser } from '@/lib/supabase/page-user';
import { redirect } from 'next/navigation';
import { InvoiceCenter } from '@/components/invoice-center';
import { isMoneyAccount } from '@/lib/benefits';
import { loadCardInvoiceInputs } from '@/lib/card-invoices-query';
import type { PaymentCard } from '@/lib/payment-cards';
import { createClient } from '@/lib/supabase/server';

export default async function InvoicesPage() {
  const supabase = await createClient();
  const user = await pageUser(supabase);
  if (!user) redirect('/auth');
  // O mesmo carregamento do calendário e do extrato de cada conta.
  const [{ data, error }, accounts] = await Promise.all([
    loadCardInvoiceInputs(supabase),
    supabase
      .from('payment_cards')
      .select('*')
      .eq('kind', 'account')
      .order('created_at'),
  ]);
  return (
    <InvoiceCenter
      entries={data?.entries ?? []}
      cards={data?.cards ?? []}
      cycles={data?.cycles ?? []}
      payments={data?.payments ?? []}
      accounts={((accounts.data ?? []) as PaymentCard[]).filter(isMoneyAccount)}
      bills={data?.bills ?? []}
      limits={data?.limits ?? []}
      initialError={error ?? ''}
    />
  );
}
