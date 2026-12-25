// "Cofrinhos" do Resumo › Dia: rendimento menos o que foi retirado no dia
// (o mesmo sinal vale para o número e para a frase). Puro.
import Decimal from 'decimal.js';
import type { TransactionRow } from './domain';
import { saoDate } from './expense-insights';
import { money } from './money';

export type VaultDayInput = {
  name: string;
  /** Rendimento líquido do dia, nunca negativo (`yieldOnly`). */
  net: Decimal;
  transactions: Pick<TransactionRow, 'kind' | 'amount' | 'occurred_at'>[];
};

/**
 * Aporte não conta como ganho, mas abate a retirada: passar dinheiro de um
 * cofrinho para outro não deixa o dia negativo.
 */
export function vaultDay(vaults: VaultDayInput[], day: string) {
  const earned = vaults.reduce(
    (sum, vault) => sum.plus(vault.net),
    new Decimal(0),
  );
  let taken = new Decimal(0);
  let saved = new Decimal(0);
  const from: string[] = [];
  for (const vault of vaults)
    for (const item of vault.transactions) {
      if (saoDate(item.occurred_at) !== day) continue;
      if (item.kind === 'deposit') saved = saved.plus(item.amount);
      if (item.kind !== 'withdrawal') continue;
      taken = taken.plus(item.amount);
      if (!from.includes(vault.name)) from.push(vault.name);
    }
  const withdrawn = Decimal.max(0, taken.minus(saved));
  const total = earned.minus(withdrawn);
  if (withdrawn.isZero())
    return { total, withdrawn, value: `+${money(total)}`, reason: null };
  const offset = saved.gt(0)
    ? `, já descontados ${money(saved)} que você guardou no dia`
    : '';
  const facts = `você retirou ${money(withdrawn)} (${from.join(', ')})${offset}, e os cofrinhos renderam ${money(earned)}.`;
  return {
    total,
    withdrawn,
    value: total.gt(0) ? `+${money(total)}` : money(total),
    reason: total.lt(0)
      ? `Negativo porque ${facts}`
      : `${facts[0].toUpperCase()}${facts.slice(1)}`,
  };
}
