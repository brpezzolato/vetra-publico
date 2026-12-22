import { BANKS, bankLogoOf, suggestedBank, type BankId } from './banks';

/** Nome do banco do cofrinho: um do acervo (lib/banks.ts) ou texto livre. */
export type BankName = string;
export type TransactionKind = 'deposit' | 'withdrawal' | 'adjustment';

export type PiggyBankRow = {
  id: string;
  user_id: string;
  bank: BankName;
  name: string;
  product: string;
  cdi_percentage: number | string;
  tax_rule: 'Regressivo' | 'Isento';
  /** Frase exibida. A conta usa `iof_exempt`. */
  iof_rule: string;
  /** Sem IOF desde o primeiro dia. */
  iof_exempt: boolean;
  accrues_on_deposit_day: boolean;
  rate_limit: number | string | null;
  excess_rate: number | string;
  policy_version: string;
  policy_started_at: string | null;
  policy_ends_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  /** Em que telas o cofrinho aparece e soma (lib/vault-visibility.ts). */
  show_on_home?: boolean;
  show_on_vaults?: boolean;
  show_on_summary?: boolean;
};

export type TransactionRow = {
  id: string;
  user_id: string;
  piggy_bank_id: string;
  kind: TransactionKind;
  amount: number | string;
  occurred_at: string;
  note: string | null;
  /** Conta de onde saiu ou para onde foi. */
  account?: string | null;
  created_at: string;
  updated_at: string;
};

export type SnapshotRow = {
  id: string;
  user_id: string;
  piggy_bank_id: string;
  snapshot_date: string;
  gross_balance: number | string;
  net_balance: number | string;
  /** The bank's own split of what it withholds, when it was copied from the
   * "Impostos no resgate" screen. Both or neither; together they equal
   * gross − net (enforced by the database). */
  iof?: number | string | null;
  income_tax?: number | string | null;
  source: string;
  created_at: string;
};

export type DailyRate = { date: string; rate: string };

export type BankEarningCredit = {
  id: string;
  user_id: string;
  piggy_bank_id: string;
  occurred_at: string;
  net_amount: number | string;
  source: string;
  created_at: string;
};

export type PiggyBank = PiggyBankRow & {
  transactions: TransactionRow[];
  snapshots: SnapshotRow[];
  earningCredits?: BankEarningCredit[];
};

/** Como cada produto credita o rendimento. */
type ProductRules = {
  /** Dia em que o rendimento de uma competência aparece na conta. */
  creditSchedule: 'next-business-day' | 'tue-sat';
  /** Com que atraso, em dias úteis, o produto aplica o CDI. */
  cdiLagBusinessDays: number;
  /** Se isento de IOF, o crédito já chega líquido de IR (conciliado por crédito). */
  creditsNetWhenIofExempt: boolean;
  /** O teto promocional é um só para todos os cofrinhos do banco. */
  sharedRateLimit: boolean;
  /** Prazo público do primeiro crédito, em dias úteis; `null` se não há. */
  firstCreditBusinessDays: number | null;
  /** Página oficial das regras; `null` se não há uma. */
  rulesUrl: string | null;
  /** Observação sobre como o app calcula este produto. */
  note: string;
};

const ESTIMATE_NOTE =
  'O rendimento é estimado pelo CDI e pelo percentual que você informou. Quando o saldo do banco for outro, use "Atualizar saldo": o Vetra passa a contar a partir dele.';

const GENERIC_RULES: ProductRules = {
  creditSchedule: 'next-business-day',
  cdiLagBusinessDays: 0,
  creditsNetWhenIofExempt: false,
  sharedRateLimit: false,
  firstCreditBusinessDays: null,
  rulesUrl: null,
  note: ESTIMATE_NOTE,
};

/** O que muda em cada banco. Os demais seguem `GENERIC_RULES`. */
const RULES: Partial<Record<BankId, Partial<ProductRules>>> = {
  // Credita seg–sex em ter–sáb.
  nubank: {
    creditSchedule: 'tue-sat',
    rulesUrl: 'https://nubank.com.br/nu/caixinhas',
  },
  // CDI de dois dias úteis antes; teto promocional único por pessoa.
  'mercado-pago': {
    cdiLagBusinessDays: 2,
    creditsNetWhenIofExempt: true,
    sharedRateLimit: true,
    firstCreditBusinessDays: 2,
    rulesUrl: 'https://www.mercadopago.com.br/cofrinhos',
  },
  itau: { creditSchedule: 'tue-sat' },
};

/** Id do acervo pelo nome do banco do cofrinho. */
export const bankIdOf = (bank: BankName): BankId =>
  BANKS.find((item) => item.name === bank)?.id ?? suggestedBank(bank);

/** Regras de crédito do produto (ver `ProductRules`). */
export const productRules = (bank: BankName): ProductRules => ({
  ...GENERIC_RULES,
  ...RULES[bankIdOf(bank)],
});

/** Cor da marca do banco do cofrinho. */
export const bankColor = (bank: BankName): string =>
  BANKS.find((item) => item.id === bankIdOf(bank))?.color ??
  'var(--muted-foreground)';

/** Logo do banco do cofrinho; `null` fora do acervo. */
export const bankLogo = (bank: BankName): string | null =>
  bankLogoOf(bankIdOf(bank));

/** Frases gravadas com o cofrinho. A conta usa `tax_rule` e `iof_exempt`. */
export const iofRuleText = (exempt: boolean) =>
  exempt
    ? 'Isento desde o primeiro dia'
    : 'Regressivo até o 29º dia; zero a partir do 30º';
