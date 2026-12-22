import type { PaymentCard } from './payment-cards';

/**
 * Benefício do trabalho (vale-refeição, transporte…): uma conta com saldo
 * próprio, que só paga aquilo. Mora em `payment_cards` com `benefit`
 * preenchido. Uma empresa pode ter vários: "Caju Refeição", "Caju Alimentação".
 *
 * O dinheiro é carimbado, então fica fora do "Ainda dá para gastar", do valor
 * do dia, do pagamento de fatura e das transferências. A compra conta em Gastos.
 */
export const BENEFIT_TYPES = [
  { id: 'refeicao', name: 'Refeição' },
  { id: 'alimentacao', name: 'Alimentação' },
  { id: 'transporte', name: 'Transporte' },
  { id: 'combustivel', name: 'Combustível' },
  { id: 'saude', name: 'Saúde' },
  { id: 'cultura', name: 'Cultura' },
  { id: 'educacao', name: 'Educação' },
  { id: 'livre', name: 'Saldo livre' },
  { id: 'outro', name: 'Outro' },
] as const;

export type BenefitType = (typeof BENEFIT_TYPES)[number]['id'];

export const benefitName = (type: string | null | undefined) =>
  BENEFIT_TYPES.find((item) => item.id === type)?.name ?? 'Benefício';

export const isBenefit = (card: Pick<PaymentCard, 'benefit'>) => !!card.benefit;

/** Conta com dinheiro de uso livre: paga fatura, transfere e guarda. */
export const isMoneyAccount = (card: Pick<PaymentCard, 'kind' | 'benefit'>) =>
  card.kind === 'account' && !card.benefit;

/** Categoria da recarga: entra no saldo, não é renda. */
export const RECHARGE_CATEGORY = 'Benefício';
