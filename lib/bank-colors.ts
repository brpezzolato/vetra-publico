import { bankById } from './banks';

/** A cor de um banco pela chave; neutra para um que não está no acervo. */
export const bankColour = (bank: string | null | undefined) =>
  bankById(bank)?.color ?? 'var(--muted-foreground)';

/**
 * Pedaço da barra da home: saldo na cor do banco, limite livre num tom mais
 * claro da mesma cor.
 */
export function barColour(
  bank: string | null | undefined,
  kind: 'balance' | 'limit',
) {
  const colour = bankColour(bank);
  return kind === 'limit'
    ? `color-mix(in srgb, ${colour} 45%, transparent)`
    : colour;
}
