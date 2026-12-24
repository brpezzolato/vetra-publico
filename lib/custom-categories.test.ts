import { describe, expect, it } from 'vitest';
import { allCategories, categoryError } from './custom-categories';

describe('categorias criadas', () => {
  it('entram depois das fixas, em ordem, com Outros no fim', () => {
    const list = allCategories(['Viagem', 'Academia']);
    expect(list.slice(-3)).toEqual(['Academia', 'Viagem', 'Outros']);
    expect(list[0]).toBe('Alimentação');
  });

  it('não repete uma categoria fixa', () => {
    expect(allCategories(['lazer'])).toEqual(allCategories([]));
  });

  it('recusa vazia, comprida e repetida', () => {
    expect(categoryError('  ', [])).toMatch(/nome/);
    expect(categoryError('a'.repeat(41), [])).toMatch(/40/);
    expect(categoryError('alimentacao', [])).toMatch(/Alimentação/);
    expect(categoryError(' viagem ', ['Viagem'])).toMatch(/Viagem/);
    expect(categoryError('Academia', ['Viagem'])).toBeNull();
  });
});
