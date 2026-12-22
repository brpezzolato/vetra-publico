import { pageUser } from '@/lib/supabase/page-user';
import { redirect } from 'next/navigation';
import { InstallmentsCenter } from '@/components/installments-center';
import { loadInstallmentSchedule } from '@/lib/installments';
import { createClient } from '@/lib/supabase/server';

/** Parcelamentos: o que falta pagar em parcelas, mês a mês, pelas faturas. */
export default async function InstallmentsPage() {
  const supabase = await createClient();
  const user = await pageUser(supabase);
  if (!user) redirect('/auth');
  // As mesmas faturas da tela de Faturas, com as parcelas previstas.
  const { parts, marks, cards, error } =
    await loadInstallmentSchedule(supabase);
  return (
    <InstallmentsCenter
      parts={parts}
      marks={marks}
      userId={user.id}
      cards={cards}
      error={error ?? ''}
    />
  );
}
