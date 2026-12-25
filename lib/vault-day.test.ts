import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { vaultDay, type VaultDayInput } from './vault-day';

const plain = (text: string | null) => text?.replace(/\s/g, ' ') ?? null;
const vault = (
  name: string,
  net: string,
  ...moves: ['deposit' | 'withdrawal', string, string][]
): VaultDayInput => ({
  name,
  net: new Decimal(net),
  transactions: moves.map(([kind, amount, occurred_at]) => ({
    kind,
    amount,
    occurred_at,
  })),
});

describe('cofrinhos no dia', () => {
  it('desconta a retirada e explica o negativo', () => {
    // 22h19 de 24/12 em São Paulo: o saque é do dia 24, não do 25.
    const vaults = [
      vault('Viagem', '1.50', ['withdrawal', '20', '2026-12-25T01:19:17Z']),
      vault('Reserva', '0'),
    ];
    const day = vaultDay(vaults, '2026-12-24');
    expect(day.total.toFixed(2)).toBe('-18.50');
    expect(plain(day.value)).toBe('-R$ 18,50');
    expect(plain(day.reason)).toBe(
      'Negativo porque você retirou R$ 20,00 (Viagem), e os cofrinhos renderam R$ 1,50.',
    );
    expect(vaultDay(vaults, '2026-12-25').withdrawn.toFixed(2)).toBe('0.00');
  });

  it('sem retirada, só o rendimento; aporte não é ganho', () => {
    const day = vaultDay(
      [vault('Viagem', '1.50', ['deposit', '100', '2026-12-24T15:00:00Z'])],
      '2026-12-24',
    );
    expect(plain(day.value)).toBe('+R$ 1,50');
    expect(day.reason).toBeNull();
  });

  it('passar de um cofrinho para outro não deixa negativo', () => {
    const day = vaultDay(
      [
        vault('A', '1', ['withdrawal', '50', '2026-12-24T15:00:00Z']),
        vault('B', '0', ['deposit', '50', '2026-12-24T15:01:00Z']),
      ],
      '2026-12-24',
    );
    expect(plain(day.value)).toBe('+R$ 1,00');
    expect(day.reason).toBeNull();
  });

  it('retirada menor que o rendimento segue positiva, com a explicação', () => {
    const day = vaultDay(
      [vault('A', '3', ['withdrawal', '1', '2026-12-24T15:00:00Z'])],
      '2026-12-24',
    );
    expect(plain(day.value)).toBe('+R$ 2,00');
    expect(plain(day.reason)).toMatch(/^Você retirou R\$ 1,00/);
  });
});
