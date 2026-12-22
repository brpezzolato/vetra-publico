// Estorno do cartão ↔ compra estornada. Puro.
// Pareados e "fora das contas", os dois somem dos gastos e, na fatura, um
// anula o outro (`ownBalance` desconta estorno fora das contas).
import Decimal from 'decimal.js';
import { saoDate } from './expense-insights';

export type PairableEntry = {
  id: string;
  entry_type: string;
  amount: number | string;
  category?: string | null;
  description?: string | null;
  occurred_at: string;
  excluded_from_totals?: boolean | null;
  installment_group_id?: string | null;
  installment_purchase_total?: number | string | null;
};

const REFUND = 'Estorno';
const DAY = 86_400_000;
/** Estorno chega até 60 dias depois da compra. */
const MAX_DAYS = 60;
/** Sem o nome no estorno, só pareia se a compra for única e recente. */
const NAMELESS_DAYS = 7;

const plain = (value: string | null | undefined) =>
  (value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const dayNumber = (instant: string) => Date.parse(saoDate(instant));

/** "Estorno de Uber - NuPay" cita a compra "Uber". */
function named(refund: PairableEntry, purchase: PairableEntry) {
  const text = ` ${plain(refund.description)} `;
  const first = plain(purchase.description).split(' ')[0];
  return first.length >= 3 && text.includes(` ${first} `);
}

type Pair = { refund: PairableEntry; purchases: PairableEntry[] };

/**
 * Cada estorno com a compra (ou o parcelamento) que ele estorna, numa conta.
 * Estorno já fora das contas pareia primeiro e fica com a compra dele.
 */
function pairUp(entries: PairableEntry[]): Pair[] {
  const purchases = entries.filter(
    (entry) => entry.entry_type === 'expense' && !entry.installment_group_id,
  );
  const refunds = entries
    .filter(
      (entry) => entry.entry_type === 'income' && entry.category === REFUND,
    )
    // Os já pareados primeiro: ficam com a compra deles.
    .sort(
      (a, b) =>
        Number(!a.excluded_from_totals) - Number(!b.excluded_from_totals) ||
        a.occurred_at.localeCompare(b.occurred_at),
    );
  const used = new Set<string>();
  const pairs: Pair[] = [];
  for (const refund of refunds) {
    const refundDay = dayNumber(refund.occurred_at);
    const candidates = purchases.filter((purchase) => {
      if (used.has(purchase.id)) return false;
      if (!new Decimal(purchase.amount).eq(refund.amount)) return false;
      const gap = (refundDay - dayNumber(purchase.occurred_at)) / DAY;
      // O estorno pode vir datado à meia-noite, antes da hora da compra.
      return gap >= -1 && gap <= MAX_DAYS;
    });
    const byName = candidates.filter((purchase) => named(refund, purchase));
    const recent = candidates.filter(
      (purchase) =>
        (refundDay - dayNumber(purchase.occurred_at)) / DAY <= NAMELESS_DAYS,
    );
    const pool = byName.length ? byName : recent.length === 1 ? recent : [];
    // A mais próxima do estorno; já fora das contas primeiro.
    const match = pool.sort(
      (a, b) =>
        Number(!a.excluded_from_totals) - Number(!b.excluded_from_totals) ||
        b.occurred_at.localeCompare(a.occurred_at),
    )[0];
    // Parcelada cancelada: o estorno vem do total da compra e leva todas as
    // parcelas.
    const group = match ? [match] : installmentGroup(entries, refund, used);
    if (!group) continue;
    for (const row of group) used.add(row.id);
    pairs.push({ refund, purchases: group });
  }
  return pairs;
}

/**
 * Ids a marcar "fora das contas" (uma conta): cada estorno ainda contando e
 * a compra que ele estorna. Estorno já fora das contas não reabre o que o
 * usuário desfez; compra já fora das contas (cancelada à mão) também pareia,
 * para o estorno não abater duas vezes.
 */
export function refundPairs(entries: PairableEntry[]): string[] {
  return pairUp(entries).flatMap(({ refund, purchases }) =>
    refund.excluded_from_totals
      ? []
      : [
          refund.id,
          ...purchases
            .filter((purchase) => !purchase.excluded_from_totals)
            .map((purchase) => purchase.id),
        ],
  );
}

/**
 * Compras estornadas pelo banco (todas as contas), para o extrato mostrar
 * "cancelada". Só conta par já fora das contas: o usuário pode ter desfeito.
 */
export function refundedPurchases(
  entries: (PairableEntry & { account: string })[],
): Set<string> {
  const byAccount = new Map<string, PairableEntry[]>();
  for (const entry of entries)
    byAccount.set(entry.account, [
      ...(byAccount.get(entry.account) ?? []),
      entry,
    ]);
  const ids = new Set<string>();
  for (const rows of byAccount.values())
    for (const { refund, purchases } of pairUp(rows))
      if (refund.excluded_from_totals)
        for (const purchase of purchases)
          if (purchase.excluded_from_totals) ids.add(purchase.id);
  return ids;
}

/** O parcelamento cujo total é o valor do estorno e cuja compra ele cita. */
function installmentGroup(
  entries: PairableEntry[],
  refund: PairableEntry,
  used: Set<string>,
) {
  const refundDay = dayNumber(refund.occurred_at);
  const groups = new Map<string, PairableEntry[]>();
  for (const entry of entries)
    if (
      entry.entry_type === 'expense' &&
      entry.installment_group_id &&
      !used.has(entry.id)
    )
      groups.set(entry.installment_group_id, [
        ...(groups.get(entry.installment_group_id) ?? []),
        entry,
      ]);
  const found = [...groups.values()].filter((rows) => {
    const first = rows
      .map((row) => dayNumber(row.occurred_at))
      .sort((a, b) => a - b)[0];
    const gap = (refundDay - first) / DAY;
    if (gap < -1 || gap > MAX_DAYS) return false;
    // O total de uma vez, ou só a 1ª parcela.
    const amountFits = rows.some(
      (row) =>
        (row.installment_purchase_total != null &&
          new Decimal(row.installment_purchase_total).eq(refund.amount)) ||
        new Decimal(row.amount).eq(refund.amount),
    );
    // Sem o nome no estorno, só compra recente.
    return amountFits && (named(refund, rows[0]) || gap <= NAMELESS_DAYS);
  });
  return found.length === 1 ? found[0] : null;
}

type Collapsible = PairableEntry & {
  account: string;
  invoice_due_override?: string | null;
  installment_number?: number | null;
  installment_total?: number | null;
};

/**
 * Parcelada estornada vira uma compra só, na fatura do estorno:
 * as parcelas seguintes não aparecem nas próximas faturas e o extrato mostra
 * uma linha "cancelada". Só com o
 * par fora das contas, como `refundedPurchases`.
 */
export function collapseRefundedInstallments<T extends Collapsible>(
  entries: T[],
  /** Fatura: o valor do estorno (zera com ele). Extrato: o total da compra. */
  amount: 'refund' | 'total' = 'refund',
): T[] {
  const byAccount = new Map<string, T[]>();
  for (const entry of entries)
    byAccount.set(entry.account, [
      ...(byAccount.get(entry.account) ?? []),
      entry,
    ]);
  const drop = new Set<string>();
  const merged = new Map<string, T>();
  for (const rows of byAccount.values())
    for (const { refund, purchases } of pairUp(rows)) {
      if (
        purchases.length < 2 ||
        !refund.excluded_from_totals ||
        purchases.some((purchase) => !purchase.excluded_from_totals)
      )
        continue;
      const parts = purchases as T[];
      const first = [...parts].sort(
        (a, b) =>
          (a.installment_number ?? 0) - (b.installment_number ?? 0) ||
          a.occurred_at.localeCompare(b.occurred_at),
      )[0];
      for (const part of parts) drop.add(part.id);
      merged.set(first.id, {
        ...first,
        amount: Number(
          (amount === 'total'
            ? parts.reduce((sum, part) => sum.plus(part.amount), new Decimal(0))
            : new Decimal(refund.amount)
          ).toFixed(2),
        ),
        installment_group_id: null,
        installment_number: null,
        installment_total: null,
        installment_purchase_total: null,
        invoice_due_override:
          (refund as T).invoice_due_override ?? first.invoice_due_override,
      });
    }
  if (!drop.size) return entries;
  return entries.flatMap((entry) =>
    merged.has(entry.id)
      ? [merged.get(entry.id)!]
      : drop.has(entry.id)
        ? []
        : [entry],
  );
}
