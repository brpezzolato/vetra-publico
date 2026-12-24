import { describe, expect, it } from 'vitest';
import { displayCardName, nicknameError, nicknamesOf } from './card-nicknames';

const cards = [
  { account: 'Itaú Crédito', nickname: 'Do dia a dia' },
  { account: 'PicPay Gold', nickname: null },
  { account: 'Flash', nickname: '  ' },
];

describe('apelido dos cartões', () => {
  it('troca só o cartão que tem apelido', () => {
    const names = nicknamesOf(cards);
    expect(names).toEqual({ 'Itaú Crédito': 'Do dia a dia' });
    expect(displayCardName('Itaú Crédito', names)).toBe('Do dia a dia');
    expect(displayCardName('PicPay Gold', names)).toBe('PicPay Gold');
    expect(displayCardName('constructor', names)).toBe('constructor');
  });

  it('recusa nome de outro cartão e aceita vazio', () => {
    expect(nicknameError('do DIA a dia', 'Flash', cards)).toMatch(/Outro/);
    expect(nicknameError('picpay gold', 'Flash', cards)).toMatch(/Outro/);
    expect(nicknameError('Do dia a dia', 'Itaú Crédito', cards)).toBeNull();
    expect(nicknameError(' ', 'Flash', cards)).toBeNull();
    expect(nicknameError('a'.repeat(41), 'Flash', cards)).toMatch(/máximo/);
  });
});
