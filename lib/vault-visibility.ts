// Em que telas cada cofrinho aparece e entra nos totais. Puro.
// Escolha por cofrinho nas Configurações: um cofrinho dado em garantia pode sair do Início e seguir em Cofrinhos.
import type { PiggyBankRow } from './domain';

export type VaultScreen = 'home' | 'vaults' | 'summary';

export const VAULT_SCREENS: { key: VaultScreen; label: string }[] = [
  { key: 'home', label: 'Início' },
  { key: 'vaults', label: 'Cofrinhos' },
  { key: 'summary', label: 'Resumo e retrospectiva' },
];

export const visibilityColumn = (screen: VaultScreen) =>
  `show_on_${screen}` as const;

/** Sem a coluna (dado antigo), aparece. */
export function shownOn(
  bank: Pick<
    PiggyBankRow,
    'show_on_home' | 'show_on_vaults' | 'show_on_summary'
  >,
  screen: VaultScreen,
) {
  return bank[visibilityColumn(screen)] !== false;
}
