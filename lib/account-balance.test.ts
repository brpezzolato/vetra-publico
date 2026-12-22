import { describe, expect, it } from 'vitest';
import { accountBalance, type AccountInputs } from './account-balance';
import type { PaymentCard } from './payment-cards';

const conta = {
  account: 'Conta Inter',
  bank_id: 'inter',
  kind: 'account',
  opening_balance: '1000.00',
  opening_at: '2026-12-10T12:00:00Z',
} as PaymentCard;
const now = new Date('2026-12-20T12:00:00Z');
const entry = (amount: number, at: string, extra: object = {}) =>
  ({
    id: `${amount}${at}`,
    account: 'Conta Inter',
    entry_type: 'expense',
    amount,
    occurred_at: at,
    description: 'x',
    category: 'Outros',
    ...extra,
  }) as AccountInputs['entries'][number];
const balance = (extra: Partial<AccountInputs>) =>
  accountBalance(
    conta,
    { entries: [], transfers: [], payments: [], vaultMovements: [], ...extra },
    now,
  ).toFixed(2);

describe('saldo da conta', () => {
  it('sem movimento, é o saldo informado', () =>
    expect(balance({})).toBe('1000.00'));
  it('soma entradas e tira gastos; compra de outra conta não mexe', () =>
    expect(
      balance({
        entries: [
          entry(100, '2026-12-11T12:00:00Z'),
          entry(500, '2026-12-12T12:00:00Z', { entry_type: 'income' }),
          entry(70, '2026-12-12T12:00:00Z', { account: 'Nubank' }),
        ],
      }),
    ).toBe('1400.00'));
  it('o que é de antes do saldo informado, ou do futuro, não conta', () =>
    expect(
      balance({
        entries: [
          entry(100, '2026-12-09T12:00:00Z'),
          entry(100, '2026-12-25T12:00:00Z'),
        ],
      }),
    ).toBe('1000.00'));
  it('compra dividida tira o valor cheio', () =>
    expect(
      balance({
        entries: [entry(50, '2026-12-11T12:00:00Z', { full_amount: 100 })],
      }),
    ).toBe('900.00'));
  it('fatura paga, transferência e cofrinho mexem no saldo', () =>
    expect(
      balance({
        payments: [
          {
            id: 'p',
            account: 'Nubank',
            amount: 200,
            paid_at: '2026-12-12T12:00:00Z',
            paid_from: 'Conta Inter',
          },
        ],
        transfers: [
          {
            id: 't',
            user_id: 'u',
            from_account: 'Outra',
            to_account: 'Conta Inter',
            amount: 30,
            occurred_at: '2026-12-13T12:00:00Z',
            created_at: '',
          },
        ],
        vaultMovements: [
          {
            id: 'v',
            kind: 'deposit',
            amount: 100,
            occurred_at: '2026-12-14T12:00:00Z',
            account: 'Conta Inter',
          },
          {
            id: 'w',
            kind: 'withdrawal',
            amount: 20,
            occurred_at: '2026-12-15T12:00:00Z',
            account: 'Conta Inter',
          },
        ],
      }),
    ).toBe('750.00'));
});
