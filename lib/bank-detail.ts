import type { BankId } from './banks';
import type { BenefitType } from './benefits';

/** Uma linha do extrato de uma conta (/bancos/[banco]). */
export type BankTransaction = {
  id: string;
  /** yyyy-mm-dd, no fuso de São Paulo. */
  date: string;
  /** Instante do lançamento, para achar repasses. */
  at: string | null;
  /** Positivo entra, negativo sai. */
  amount: number;
  description: string;
  /** Transferência, Fatura, Cofrinho… (rótulo pronto) ou null. */
  kind: string | null;
  category: string | null;
  /**
   * Para o resumo contar só o que é de verdade:
   *   external — de ou para terceiros;
   *   internal — entre contas próprias, cofrinho.
   */
  flow: 'external' | 'internal';
  /** De que tabela veio: diz o que dá para abrir e apagar. */
  source: 'entry' | 'transfer' | 'invoice' | 'vault';
  /** "Fora das contas": aparece no extrato, não soma no resumo. */
  excluded?: boolean;
};

export type BankDetail = {
  bank: BankId;
  /** Nome que a pessoa deu à conta. */
  account: string;
  balance: number;
  /** Vale-refeição e afins; `null` na conta comum. */
  benefit: BenefitType | null;
  /** Quando o saldo foi informado por último. */
  openingAt: string;
  days: number;
  transactions: BankTransaction[];
  /** Os cartões do mesmo banco, somados. */
  card: {
    limit: number | null;
    available: number | null;
    /** A fatura mais próxima: o valor que falta pagar. */
    bill: { dueDate: string; total: number; closingDate: string | null } | null;
  } | null;
  vaults: { count: number; total: number };
};
