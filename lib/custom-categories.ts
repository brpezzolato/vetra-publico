// Categorias criadas pelo usuário (tabela custom_categories), somadas às fixas
// de lib/expense-categories.ts em toda lista de escolha.
import { EXPENSE_CATEGORIES } from './expense-categories';

export const CATEGORY_MAX = 40;
export const CATEGORIES_KEY = 'vetra:custom-categories';

export const cleanCategory = (value: string) =>
  value.trim().replace(/\s+/g, ' ');

/** Sem acento e sem caixa: "Alimentacao" é a mesma "Alimentação". */
const fold = (value: string) =>
  cleanCategory(value)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const byName = (a: string, b: string) => a.localeCompare(b, 'pt-BR');

/** As fixas, depois as criadas em ordem alfabética, e "Outros" no fim. */
export function allCategories(custom: string[]): string[] {
  const fixed = EXPENSE_CATEGORIES.filter((name) => name !== 'Outros');
  const known = new Set(EXPENSE_CATEGORIES.map(fold));
  return [
    ...fixed,
    ...custom.filter((name) => !known.has(fold(name))).toSorted(byName),
    'Outros',
  ];
}

/** Por que a categoria não pode ser criada, ou null. */
export function categoryError(value: string, custom: string[]) {
  const name = cleanCategory(value);
  if (!name) return 'Dê um nome à categoria.';
  if (name.length > CATEGORY_MAX)
    return `O nome tem no máximo ${CATEGORY_MAX} letras.`;
  const same = [...EXPENSE_CATEGORIES, ...custom].find(
    (item) => fold(item) === fold(name),
  );
  return same ? `A categoria "${same}" já existe.` : null;
}

const EMPTY: string[] = [];
let current: string[] | null = null;
const listeners = new Set<() => void>();

/** A cópia do aparelho, para as listas já abrirem completas. */
export function readCategories() {
  if (current) return current;
  if (typeof window === 'undefined') return EMPTY;
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(CATEGORIES_KEY) ?? '[]',
    );
    current = Array.isArray(saved)
      ? saved.filter((item): item is string => typeof item === 'string')
      : EMPTY;
  } catch {
    current = EMPTY;
  }
  return current;
}

export function writeCategories(names: string[]) {
  const next = names.toSorted(byName);
  if (JSON.stringify(next) === JSON.stringify(readCategories())) return;
  current = next;
  try {
    localStorage.setItem(CATEGORIES_KEY, JSON.stringify(next));
  } catch {}
  listeners.forEach((listener) => listener());
}

export function subscribeCategories(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const noCategories = () => EMPTY;
