'use client';

import { dateFormat } from '@/lib/intl-cache';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock3, Trash2 } from 'lucide-react';
import type { FinancialEntry } from '@/lib/financial-tracker';
import { createClient } from '@/lib/supabase/client';
import { MerchantAliasDialog } from '@/components/merchant-alias-dialog';
import { NameRulesSection } from '@/components/name-rules-section';
import { refreshMountedWidgets } from '@/lib/manual-refresh';
import { duplicatePairs, merchantKey } from '@/lib/expense-insights';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useExpenseCategories } from '@/components/custom-categories';
import { CardName } from '@/components/card-name';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { resolveCardBank, type PaymentCard } from '@/lib/payment-cards';
import { money } from '@/lib/money';
import type { MerchantAlias } from '@/lib/merchant-aliases';
import { WeeklyExpenseSummary } from '@/components/weekly-expense-summary';

type Rule = { merchant: string; category: string };
type NameRule = MerchantAlias;
const date = (s: string) =>
  dateFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(s));

export function ExpenseAssistant({
  userId,
  entries,
  onChanged,
  cards,
  settings = false,
  weekly = true,
  heading,
}: {
  userId: string;
  entries: FinancialEntry[];
  cards: PaymentCard[];
  onChanged: () => Promise<void>;
  settings?: boolean;
  /** O resumo semanal (o extrato não repete o da home). */
  weekly?: boolean;
  /** Título acima das duplicatas; some junto com elas. */
  heading?: string;
}) {
  const categories = useExpenseCategories();
  const db = useMemo(() => createClient(), []);
  const [rules, setRules] = useState<Rule[]>([]),
    [reviews, setReviews] = useState<string[]>([]),
    [nameRules, setNameRules] = useState<NameRule[]>([]),
    [creatingNameRule, setCreatingNameRule] = useState(false),
    [editingNameRule, setEditingNameRule] = useState<NameRule | null>(null);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [ready, setReady] = useState(false);
  const [merchant, setMerchant] = useState(''),
    [category, setCategory] = useState('');
  const load = useCallback(async () => {
    const results = await Promise.all(
      ['merchant_rules', 'expense_reviews', 'merchant_aliases'].map((t) =>
        db.from(t).select('*'),
      ),
    );
    if (results.some((r) => r.error))
      throw new Error(
        'Não foi possível carregar o assistente. Tente atualizar.',
      );
    setRules(results[0].data as Rule[]);
    setReviews((results[1].data ?? []).map((r) => r.pair_key));
    setNameRules(
      ((results[2].data ?? []) as NameRule[]).sort((a, b) =>
        a.name.localeCompare(b.name, 'pt-BR'),
      ),
    );
    setReady(true);
  }, [db]);
  useEffect(() => {
    void Promise.resolve()
      .then(load)
      .catch((e) => setError(e.message));
  }, [load, entries]);
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
      await load();
    } catch {
      setError(
        'Não foi possível concluir. Confira a conexão e tente novamente.',
      );
    } finally {
      setBusy(false);
    }
  }
  async function write(table: string, data: object, conflict?: string) {
    const result = await db
      .from(table)
      .upsert(
        { ...data, user_id: userId },
        conflict ? { onConflict: conflict } : undefined,
      );
    if (result.error) throw result.error;
  }
  const pairs = duplicatePairs(entries).filter((p) => !reviews.includes(p.key));
  async function saveRule(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    await run(async () => {
      await write(
        'merchant_rules',
        { merchant: merchantKey(merchant), category: category.trim() },
        'user_id,merchant',
      );
      setMerchant('');
      setCategory('');
    });
  }
  const showPairs = !settings && ready && pairs.length > 0;
  // Fora das Configurações, sem resumo, sem duplicata e sem erro: nada a mostrar.
  if (!settings && !weekly && !showPairs && !error) return null;
  return (
    <div className="mt-7 min-w-0 space-y-5">
      {heading && showPairs && (
        <h2 className="px-1 text-[11px] font-medium uppercase tracking-[.16em] text-muted-foreground">
          {heading}
        </h2>
      )}
      {/* Nas Configurações não: o resumo da semana já está na home. */}
      {!settings && weekly && <WeeklyExpenseSummary entries={entries} />}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-destructive p-3 text-sm"
        >
          {error}
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => void run(async () => {})}
          >
            Atualizar
          </Button>
        </p>
      )}
      {settings && (
        <>
          <NameRulesSection
            rules={nameRules}
            busy={busy}
            onCreate={() => setCreatingNameRule(true)}
            onEdit={setEditingNameRule}
            onDelete={(rule) =>
              void run(async () => {
                const result = await db
                  .from('merchant_aliases')
                  .delete()
                  .eq('id', rule.id);
                if (result.error) throw result.error;
              })
            }
          />
          {(creatingNameRule || editingNameRule) && (
            <MerchantAliasDialog
              key={editingNameRule?.id ?? 'nova'}
              rule={editingNameRule ?? undefined}
              onClose={() => {
                setCreatingNameRule(false);
                setEditingNameRule(null);
              }}
              onApplied={(changed) => {
                setCreatingNameRule(false);
                setEditingNameRule(null);
                void refreshMountedWidgets();
                void run(async () => {
                  if (changed) await onChanged();
                });
              }}
            />
          )}
        </>
      )}
      {settings && (
        <details className="group rounded-2xl border bg-card p-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold [&::-webkit-details-marker]:hidden after:content-[\'＋\'] group-open:after:content-[\'−\']">
            Categorias automáticas · {rules.length} regras
          </summary>
          <p className="my-3 text-sm text-muted-foreground">
            Ao trocar a categoria de um gasto, o Vetra guarda a regra daquele
            lugar. Aqui você cria, muda ou apaga cada uma.
          </p>
          <form onSubmit={saveRule} className="grid gap-3 sm:grid-cols-3">
            <Input
              aria-label="Estabelecimento da regra"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              maxLength={160}
              required
              placeholder="Estabelecimento"
            />
            <Select
              value={category}
              onValueChange={(next) => next && setCategory(next)}
            >
              <SelectTrigger
                aria-label="Categoria automática"
                className="w-full"
              >
                <SelectValue placeholder="Categoria" />
              </SelectTrigger>
              <SelectContent>
                {[...new Set([...categories, category])]
                  .filter((item) => item && item !== 'Outros')
                  .map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <Button
              disabled={busy || !ready || !merchant.trim() || !category.trim()}
            >
              Salvar regra
            </Button>
          </form>
          <ul className="mt-3 space-y-3">
            {rules.map((r) => (
              <li
                key={r.merchant}
                className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm"
              >
                <span className="break-words">
                  {r.merchant} → {r.category}
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setMerchant(r.merchant);
                      setCategory(r.category);
                    }}
                  >
                    Editar
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        if (
                          !window.confirm(
                            'Aplicar esta categoria aos gastos anteriores deste estabelecimento?',
                          )
                        )
                          return;
                        const ids = entries
                          .filter(
                            (e) =>
                              merchantKey(e.description) === r.merchant &&
                              e.entry_type === 'expense',
                          )
                          .map((e) => e.id);
                        // Lotes de 100 em paralelo, não um depois do outro.
                        const chunks: string[][] = [];
                        for (let at = 0; at < ids.length; at += 100)
                          chunks.push(ids.slice(at, at + 100));
                        const results = await Promise.all(
                          chunks.map((chunk) =>
                            db
                              .from('financial_entries')
                              .update({ category: r.category })
                              .in('id', chunk)
                              .eq('user_id', userId),
                          ),
                        );
                        const failed = results.find((item) => item.error);
                        if (failed?.error) throw failed.error;
                        await onChanged();
                      })
                    }
                  >
                    Aplicar ao histórico
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const result = await db
                          .from('merchant_rules')
                          .delete()
                          .eq('user_id', userId)
                          .eq('merchant', r.merchant);
                        if (result.error) throw result.error;
                      })
                    }
                  >
                    Remover regra
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
      {/* Só aparece quando há suspeita (depois de ler as já revisadas). */}
      {showPairs && (
        <details
          className="group overflow-hidden rounded-3xl border bg-card shadow-sm"
          open={pairs.length > 0}
        >
          <summary className="flex cursor-pointer list-none items-center gap-3 p-5 [&::-webkit-details-marker]:hidden md:p-6">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Possíveis duplicatas</span>
              <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                Revise cobranças muito parecidas
              </span>
            </span>
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs tabular-nums">
              {pairs.length}
            </span>
            <span className="text-muted-foreground group-open:hidden">＋</span>
            <span className="hidden text-muted-foreground group-open:inline">
              −
            </span>
          </summary>
          <p className="border-t px-5 pt-4 text-sm leading-relaxed text-muted-foreground md:px-6">
            Mesmo cartão, estabelecimento e valor em até 5 minutos. Nada é
            excluído automaticamente.
          </p>
          <div className="space-y-3 p-5 md:p-6">
            {pairs.slice(0, 20).map((p) => (
              <div
                key={p.key}
                className="rounded-2xl border bg-background/40 p-4 text-sm"
              >
                <div className="flex items-center gap-3">
                  <PaymentCardIcon
                    bankId={resolveCardBank(p.a.account, cards)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="truncate font-semibold">
                        {p.a.description}
                      </p>
                      <p className="font-semibold tabular-nums">
                        {money(p.a.amount)}
                      </p>
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      <CardName account={p.a.account} />
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid gap-2 rounded-xl bg-muted/45 p-3 text-xs sm:grid-cols-2">
                  <span className="flex items-center gap-2">
                    <Clock3 className="size-3.5" />
                    {date(p.a.occurred_at)}
                  </span>
                  <span className="flex items-center gap-2">
                    <Clock3 className="size-3.5" />
                    {date(p.b.occurred_at)}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await write(
                          'expense_reviews',
                          { pair_key: p.key },
                          'user_id,pair_key',
                        );
                      })
                    }
                  >
                    <CheckCircle2 />
                    São duas compras
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        if (
                          !window.confirm(
                            `Excluir o lançamento de ${date(p.b.occurred_at)} (${money(p.b.amount)}) e manter o outro?`,
                          )
                        )
                          return;
                        const result = await db
                          .from('financial_entries')
                          .delete()
                          .eq('id', p.b.id)
                          .eq('user_id', userId);
                        if (result.error) throw result.error;
                        await onChanged();
                      })
                    }
                  >
                    <Trash2 />
                    Excluir duplicata
                  </Button>
                </div>
              </div>
            ))}
            {pairs.length > 20 && (
              <p className="text-xs text-muted-foreground">
                Mostrando 20 de {pairs.length}. Revise para ver as próximas.
              </p>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
