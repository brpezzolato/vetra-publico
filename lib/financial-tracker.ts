export type FinancialEntryType = 'income' | 'expense';

export type FinancialEntry = {
  id: string;
  user_id: string;
  entry_type: FinancialEntryType;
  amount: number | string;
  description: string;
  category: string;
  notes?: string;
  installment_group_id?: string | null;
  installment_number?: number | null;
  installment_total?: number | null;
  installment_purchase_total?: number | string | null;
  invoice_due_override?: string | null;
  account: string;
  occurred_at: string;
  source: 'manual';
  /** Fora das contas: continua na fatura e na lista, sai de todo o resto. */
  excluded_from_totals?: boolean;
  /** Não conta no valor do dia (presente, gasto extraordinário). */
  excluded_from_daily?: boolean;
  /** Cobrança desta assinatura (lib/subscription-charges.ts). */
  recurring_expense_id?: string | null;
  /** O usuário desfez o vínculo automático: não volta a ligar. */
  recurring_dismissed?: boolean;
  /** Compra dividida: a parte do usuário (`amount` é o valor cheio). Ver lib/entry-share.ts. */
  split_share?: number | string | null;
  /** Dividida por igual entre tantas pessoas, ela incluída. */
  split_people?: number | null;
  /**
   * Só na leitura "dos gastos": `amount` já é a parte do usuário e o valor
   * cheio fica aqui. Nunca é gravado.
   */
  full_amount?: number | string;
  /** Parcela prevista pela fatura (lib/card-invoices.ts). Nunca é gravada. */
  projected?: boolean;
  created_at: string;
  updated_at: string;
};
