import { describe, expect, it } from 'vitest';
import { localMinute, momentOf } from './entry-moment';
import { maskMoney, moneyField, moneyOf } from './money-input';

const now = new Date('2026-12-22T17:05:42.000Z');

describe('hora de um lançamento', () => {
  it('sem mexer na data, vale o agora com os segundos', () => {
    expect(localMinute(now)).toBe('2026-12-22T14:05');
    expect(momentOf('2026-12-22T14:03', false, now)).toBe(now.toISOString());
    expect(momentOf('2026-12-22T14:05', true, now)).toBe(now.toISOString());
  });
  it('com outra data, vale o que foi digitado', () => {
    expect(momentOf('2026-12-20T09:30', true, now)).toBe(
      '2026-12-20T12:30:00.000Z',
    );
  });
});

describe('campo de dinheiro', () => {
  it('lê e escreve em centavos', () => {
    expect(moneyOf('')).toBeNull();
    expect(moneyOf(maskMoney('123456'))?.toNumber()).toBe(1234.56);
    expect(moneyOf(moneyField(-20.5))?.toNumber()).toBe(20.5);
    expect(maskMoney('')).toBe('');
  });
});
