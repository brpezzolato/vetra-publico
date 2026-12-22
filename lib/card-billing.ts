import type { CardBankId } from './payment-cards';

/**
 * Quantos dias antes do vencimento cada banco costuma fechar a fatura. Serve
 * para sugerir o fechamento no cadastro do cartão; a pessoa sempre pode mudar.
 */
export type BillingRule = {
  days: number;
  label: string;
  url?: string;
  /** Vencimentos que o banco oferece, quando são fixos. */
  dueDays?: readonly number[];
  accuracy: 'exact' | 'estimate';
};

const DEFAULT_RULE: BillingRule = {
  days: 7,
  accuracy: 'estimate',
  label:
    'A maioria dos bancos fecha a fatura cerca de 7 dias antes do vencimento. Confira o dia no app do banco.',
};

const RULES: Partial<Record<CardBankId, BillingRule>> = {
  nubank: {
    days: 7,
    accuracy: 'exact',
    label: 'O Nubank fecha a fatura 7 dias antes do vencimento.',
    url: 'https://blog.nubank.com.br/data-de-vencimento-data-fechamento-cartao-de-credito/',
  },
  picpay: {
    days: 6,
    accuracy: 'estimate',
    dueDays: [5, 10, 15, 20, 25],
    label: 'O PicPay fecha a fatura cerca de 6 dias antes do vencimento.',
    url: 'https://meajuda.picpay.com/hc/pt-br/articles/360049689032-Quando-fecha-a-fatura-do-PicPay-Card',
  },
  // Itaú fecha 7 dias antes; a melhor data de compra é o dia seguinte: 6.
  itau: {
    days: 6,
    accuracy: 'estimate',
    label:
      'O Itaú fecha a fatura 7 dias antes do vencimento, e a melhor data de compra é o dia seguinte.',
    url: 'https://www.itau.com.br/atendimento-itau/para-voce/cartao-de-credito/quando-ocorre-o-fechamento-da-fatura-do-meu-cartao',
  },
};

export const billingRule = (bank: CardBankId): BillingRule =>
  RULES[bank] ?? DEFAULT_RULE;

/** O dia de fechamento sugerido para um vencimento (1 a 31), num mês de 30 dias. */
export function suggestedClosingDay(bank: CardBankId, dueDay: number) {
  const day = dueDay - billingRule(bank).days;
  return day >= 1 ? day : day + 30;
}
