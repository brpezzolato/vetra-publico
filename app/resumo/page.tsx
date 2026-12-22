import { pageUser } from '@/lib/supabase/page-user';
import { redirect } from 'next/navigation';
import { PeriodSummaryView } from '@/components/period-summary-view';
import { isBenefit } from '@/lib/benefits';
import { allRows } from '@/lib/supabase/all-rows';
import { loadCardInvoiceInputs } from '@/lib/card-invoices-query';
import type { AllowanceDay } from '@/lib/daily-allowance';
import type { RecurringExpense } from '@/lib/expense-insights';
import { loadFinancialEntries } from '@/lib/financial-entries-query';
import type { FinancialEntry } from '@/lib/financial-tracker';
import type { PaymentCard } from '@/lib/payment-cards';
import { createClient } from '@/lib/supabase/server';

// Resumo e Calendário numa tela só (/calendario redireciona para cá).
export default async function SummaryPage() {
  const supabase = await createClient();
  const user = await pageUser(supabase);
  if (!user) redirect('/auth');
  const [entries, cards, allowances, invoices, subscriptions] =
    await Promise.all([
      loadFinancialEntries(supabase),
      supabase.from('payment_cards').select('*').order('account'),
      // Os valores do dia do "Hoje você pode", para o termômetro e a
      // sequência no azul de cada dia.
      supabase
        .from('daily_allowances')
        .select('day, allowance, benefit_allowance'),
      // As faturas com o mesmo carregamento da tela de Faturas, para o
      // vencimento no calendário ter o mesmo valor que lá.
      loadCardInvoiceInputs(supabase),
      supabase
        .from('recurring_expenses')
        .select('*')
        .eq('active', true)
        .order('next_date'),
    ]);
  // Recarga não é renda, então não vem com os lançamentos: só para o calendário.
  const benefits = ((cards.data ?? []) as PaymentCard[]).filter(isBenefit);
  const deposits = benefits.length
    ? await allRows<FinancialEntry>((from, to) =>
        supabase
          .from('financial_entries')
          .select('*')
          .eq('entry_type', 'income')
          .in(
            'account',
            benefits.map((card) => card.account),
          )
          .order('occurred_at')
          .order('id')
          .range(from, to),
      ).catch(() => [])
    : [];
  return (
    <PeriodSummaryView
      benefitDeposits={deposits}
      entries={(entries.data ?? []) as FinancialEntry[]}
      cards={(cards.data ?? []) as PaymentCard[]}
      allowances={(allowances.data ?? []) as AllowanceDay[]}
      invoices={invoices.data ?? undefined}
      subscriptions={(subscriptions.data ?? []) as RecurringExpense[]}
    />
  );
}
