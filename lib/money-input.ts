import Decimal from 'decimal.js';
import { money } from './money';

/** O que foi digitado num campo de dinheiro, em reais. Vazio é null. */
export function moneyOf(text: string): Decimal | null {
  const digits = text.replace(/\D/g, '');
  return digits ? new Decimal(digits).div(100) : null;
}

/** Máscara do campo: os dois últimos dígitos são os centavos. */
export function maskMoney(text: string) {
  const value = moneyOf(text.replace(/\D/g, '').slice(0, 13));
  return value ? money(value) : '';
}

/** Um valor já guardado, pronto para o campo (sem sinal). */
export const moneyField = (value: Decimal.Value | null | undefined) =>
  value == null ? '' : money(new Decimal(value).abs());
