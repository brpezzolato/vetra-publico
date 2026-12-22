import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  CardBill,
  CardInvoicePayment,
  CardLimitInfo,
} from './card-invoices';
import type { CardCycle } from './expense-insights';
import type { FinancialEntry } from './financial-tracker';
import { manualCardLimits } from './manual-cards';
import type { PaymentCard } from './payment-cards';
import { collapseRefundedInstallments } from './refund-pairing';
import { scopeQuery } from './supabase/scoped';

// Tudo o que as faturas precisam, de um lugar só, para Faturas, calendário e
// página do banco mostrarem os mesmos números. O RLS filtra o usuário.

export type CardInvoiceInputs = {
  /** Inclui "fora das contas": a fatura tem de bater com o banco. */
  entries: FinancialEntry[];
  /** Só cartões de crédito. */
  cards: PaymentCard[];
  cycles: CardCycle[];
  payments: CardInvoicePayment[];
  bills: CardBill[];
  limits: CardLimitInfo[];
};

export async function loadCardInvoiceInputs(
  client: SupabaseClient,
  { userId, accounts }: { userId?: string; accounts?: string[] } = {},
): Promise<{ data: CardInvoiceInputs | null; error: string | null }> {
  // Os mesmos filtros em toda tabela: todas têm `user_id` e `account`.
  const scoped = <Query>(query: Query) =>
    scopeQuery(query, { userId, accounts });

  // Lançamentos em páginas (teto de 1000 do PostgREST), junto com o resto.
  const loadEntries = async () => {
    const rows: FinancialEntry[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await scoped(
        client.from('financial_entries').select('*'),
      )
        .order('occurred_at', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (error) return { rows, error: error.message };
      rows.push(...((data ?? []) as FinancialEntry[]));
      if (!data || data.length < pageSize) return { rows, error: null };
    }
  };

  const [loaded, cards, cycles, payments] = await Promise.all([
    loadEntries(),
    scoped(client.from('payment_cards').select('*').eq('kind', 'credit')),
    scoped(client.from('card_cycles').select('*').eq('kind', 'credit')),
    scoped(client.from('card_invoice_payments').select('*')).order('paid_at', {
      ascending: false,
    }),
  ]);
  const error =
    loaded.error ??
    cards.error?.message ??
    cycles.error?.message ??
    payments.error?.message;
  if (error) return { data: null, error };
  const built = {
    // Parcelada estornada: uma compra só, na fatura do estorno.
    entries: collapseRefundedInstallments(loaded.rows),
    cards: (cards.data ?? []) as PaymentCard[],
    cycles: (cycles.data ?? []) as CardCycle[],
    payments: (payments.data ?? []) as CardInvoicePayment[],
  };
  return {
    data: {
      ...built,
      // Cartão desligado em "Mostrar em Faturas" some de toda tela de fatura.
      cards: built.cards.filter((card) => card.show_in_invoices !== false),
      bills: [],
      limits: manualCardLimits(built),
    },
    error: null,
  };
}
