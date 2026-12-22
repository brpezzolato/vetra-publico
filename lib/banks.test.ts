import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BANKS,
  BENEFIT_BRANDS,
  bankLogoOf,
  darkBankLogo,
  searchBanks,
  suggestedBank,
} from './banks';

describe('acervo de bancos', () => {
  it('tem 20 bancos, cada um com id único e logo na pasta', () => {
    expect(BANKS).toHaveLength(20);
    expect(new Set(BANKS.map((bank) => bank.id)).size).toBe(20);
    for (const bank of [...BANKS, ...BENEFIT_BRANDS]) {
      expect(existsSync(`public${bankLogoOf(bank.id)}`), bank.id).toBe(true);
      const light = darkBankLogo(bankLogoOf(bank.id)!);
      if (light) expect(existsSync(`public${light}`), light).toBe(true);
    }
  });
  it('a migração aceita exatamente os mesmos bancos e benefícios', () => {
    const sql = readFileSync('supabase/migrations/0002_beneficios.sql', 'utf8');
    const list = /bank_id_is_known check \(bank_id in \(([^)]+)\)/.exec(
      sql,
    )![1];
    expect(
      [...list.matchAll(/'([^']+)'/g)].map((item) => item[1]).sort(),
    ).toEqual(
      [
        ...BANKS.map((bank) => bank.id),
        ...BENEFIT_BRANDS.map((brand) => brand.id),
        'other',
      ].sort(),
    );
  });
  it.each([
    ['Nubank Ultravioleta', 'nubank'],
    ['Itaú Visa', 'itau'],
    ['Inter 1000', 'inter'],
    ['Internet', 'other'],
    ['Mastercard', 'other'],
    ['BB Ourocard', 'banco-do-brasil'],
  ])('reconhece %s', (name, id) => expect(suggestedBank(name)).toBe(id));
  it('procura sem acento e por apelido', () => {
    expect(searchBanks('itau').map((bank) => bank.id)).toEqual(['itau']);
    expect(searchBanks('PagSeguro').map((bank) => bank.id)).toEqual([
      'pagbank',
    ]);
    expect(searchBanks('')).toHaveLength(20);
  });
});
