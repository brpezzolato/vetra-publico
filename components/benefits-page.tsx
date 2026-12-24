'use client';

import Decimal from 'decimal.js';
import { Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchBalances, type Balances } from '@/components/account-balances';
import { AppHeader } from '@/components/app-header';
import { AdjustBalanceDialog } from '@/components/bank-dialogs';
import { AddBenefitDialog, RechargeDialog } from '@/components/benefit-dialogs';
import {
  BENEFIT_ICON,
  BenefitWalletCard,
} from '@/components/benefit-wallet-card';
import { BrandPicker } from '@/components/brand-picker';
import { EntryDetails } from '@/components/entry-details';
import { ExpenseDayList } from '@/components/expense-line';
import { GroupedRow, GroupedSection } from '@/components/grouped-list';
import { NavigationBackButton } from '@/components/navigation-back-button';
import { NextDepositDialog } from '@/components/next-deposit-dialog';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { useCardName } from '@/components/card-name';
import { Private } from '@/components/private-value';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { bankName, type BankId } from '@/lib/banks';
import {
  benefitCycles,
  isDeposit,
  shiftDays,
  type BenefitBalance,
  type BenefitCycle,
} from '@/lib/benefit-cycle';
import { benefitName, isBenefit } from '@/lib/benefits';
import { countedAmount } from '@/lib/entry-share';
import { saoDate } from '@/lib/expense-insights';
import type { FinancialEntry } from '@/lib/financial-tracker';
import {
  refreshWidgetsOnce,
  subscribeManualRefresh,
} from '@/lib/manual-refresh';
import { money } from '@/lib/money';
import type { PaymentCard } from '@/lib/payment-cards';
import { saveRoomChoice } from '@/lib/spending-room';
import { allRows } from '@/lib/supabase/all-rows';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

type Data = {
  benefits: BenefitBalance[];
  excluded: Balances['excluded'];
  cards: PaymentCard[];
  entries: FinancialEntry[];
};

const fullDay = (day: string) => day.split('-').reverse().join('/');

const groupName = (
  benefit: BenefitBalance,
  cardName: (account: string) => string,
) =>
  benefit.bank === 'other' ? cardName(benefit.key) : bankName(benefit.bank);

const cycleLabel = (cycle: BenefitCycle) =>
  !cycle.start
    ? 'Todos os lançamentos'
    : !cycle.next
      ? `Ciclo atual, desde ${fullDay(cycle.start)}`
      : `${fullDay(cycle.start)} a ${fullDay(shiftDays(cycle.next, -1))}`;

/* Benefícios (/beneficios): por empresa, o saldo, o que dá hoje, o próximo
   depósito, a previsão e o extrato por ciclo. Sem nenhum, o acervo de logos já
   aparece na tela para escolher. */
export function BenefitsPage() {
  const cardName = useCardName();
  const client = useMemo(() => createClient(), []);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState<{ brand: BankId | null } | null>(null);
  const [company, setCompany] = useState('');
  const [cycleStart, setCycleStart] = useState<string | null>(null);
  const [wallet, setWallet] = useState<string | null>(null);
  const [recharging, setRecharging] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState<BenefitBalance | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [selected, setSelected] = useState<FinancialEntry | null>(null);
  const today = saoDate(new Date());

  const load = useCallback(async () => {
    try {
      const [balances, cards] = await Promise.all([
        fetchBalances(),
        client.from('payment_cards').select('*').order('account'),
      ]);
      if (cards.error) throw cards.error;
      const all = (cards.data ?? []) as PaymentCard[];
      const names = all.filter(isBenefit).map((card) => card.account);
      const entries = names.length
        ? await allRows<FinancialEntry>((from, to) =>
            client
              .from('financial_entries')
              .select('*')
              .in('account', names)
              .order('occurred_at', { ascending: false })
              .order('id')
              .range(from, to),
          )
        : [];
      setData({
        benefits: balances.benefits,
        excluded: balances.excluded,
        cards: all,
        entries,
      });
      setError('');
    } catch {
      setError('Não foi possível carregar os seus benefícios. Tente de novo.');
    }
  }, [client]);
  useEffect(() => {
    queueMicrotask(() => {
      // A home abre já na empresa tocada.
      setCompany(
        new URLSearchParams(window.location.search).get('empresa') ?? '',
      );
      void load();
    });
    return subscribeManualRefresh(load);
  }, [load]);

  const groups = useMemo(
    () =>
      [
        ...new Map(
          (data?.benefits ?? []).map((item) => [item.group, item]),
        ).values(),
      ].sort((a, b) =>
        groupName(a, cardName).localeCompare(groupName(b, cardName)),
      ),
    [cardName, data],
  );
  const active = groups.find((item) => item.group === company) ?? groups[0];
  const wallets = useMemo(
    () => (data?.benefits ?? []).filter((item) => item.group === active?.group),
    [data, active],
  );

  const cycles = useMemo(() => {
    const types = new Map(wallets.map((item) => [item.key, item.type]));
    return benefitCycles(
      (data?.entries ?? []).filter((entry) => types.has(entry.account)),
      (account) => types.get(account),
    );
  }, [data, wallets]);
  const cycle = cycles.find((item) => item.start === cycleStart) ?? cycles[0];
  const spentIn = (account: string | null) =>
    cycle.entries
      .filter(
        (entry) =>
          entry.entry_type === 'expense' &&
          (!account || entry.account === account),
      )
      .reduce((sum, entry) => sum.plus(countedAmount(entry)), new Decimal(0))
      .toNumber();
  // A recarga fica fora da renda, mas aqui é entrada: sem o valor riscado.
  const visible = cycle.entries
    .filter((entry) => !wallet || entry.account === wallet)
    .map((entry) =>
      isDeposit(entry) ? { ...entry, excluded_from_totals: false } : entry,
    );

  const sum = (values: number[]) =>
    values.reduce((total, value) => total.plus(value), new Decimal(0));
  const total = sum(wallets.map((item) => item.balance));
  const allowance = sum(wallets.map((item) => item.today.allowance));
  const spent = sum(wallets.map((item) => item.today.spent));
  // Soma dos saldos, não do total: a sobra do transporte não paga almoço.
  const left = sum(wallets.map((item) => item.today.left));
  const over = spent.gt(allowance);
  const percent = allowance.gt(0)
    ? Math.min(100, spent.div(allowance).times(100).toNumber())
    : spent.gt(0)
      ? 100
      : 0;

  /** Troca na hora e grava; se falhar, desfaz e avisa. */
  async function count(key: string, include: boolean) {
    const previous = data;
    if (!previous) return;
    const item = { kind: 'account', key } as const;
    setError('');
    setData({
      ...previous,
      excluded: include
        ? previous.excluded.filter(
            (other) => other.kind !== 'account' || other.key !== key,
          )
        : [...previous.excluded, item],
    });
    if (await saveRoomChoice(client, item, include)) {
      void refreshWidgetsOnce();
      return;
    }
    setData(previous);
    setError('Não foi possível salvar a escolha. Tente de novo.');
  }

  return (
    <main className="min-h-dvh bg-background pb-[max(2rem,env(safe-area-inset-bottom))] text-foreground">
      <AppHeader onRefresh={load} />
      <div className="app-container mx-auto max-w-2xl py-6 md:py-9">
        <NavigationBackButton fallback="/" className="mb-5" />
        <div className="flex items-start justify-between gap-3">
          <h1 className="flex min-h-8 items-center gap-2 text-sm text-muted-foreground">
            {active && <PaymentCardIcon bankId={active.bank} size="sm" />}
            {active ? groupName(active, cardName) : 'Benefícios'}
          </h1>
          {active && (
            <Button
              size="sm"
              variant="glass"
              onClick={() => setAdding({ brand: null })}
            >
              <Plus />
              Adicionar
            </Button>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}
        {!data ? (
          !error && <Skeleton className="mt-6 h-40 rounded-3xl" />
        ) : !active ? (
          <>
            <p className="mt-1 text-2xl font-semibold tracking-tight">
              Qual você tem?
            </p>
            <section className="mt-6 rounded-[22px] bg-card p-4 ring-1 ring-border/60">
              <BrandPicker
                kind="benefit"
                onPick={(brand) => setAdding({ brand })}
              />
            </section>
          </>
        ) : (
          <>
            <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">
              <Private>{money(total.toNumber())}</Private>
            </p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {over ? 'Hoje você passou ' : 'Hoje ainda dá para gastar '}
              <span
                className={cn(
                  'font-medium tabular-nums',
                  over ? 'text-destructive' : 'text-foreground',
                )}
              >
                <Private>
                  {money((over ? spent.minus(allowance) : left).toNumber())}
                </Private>
              </span>
            </p>
            {/* Termômetro: verde até o valor do dia, vermelho além. */}
            <div
              aria-hidden="true"
              className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/10"
            >
              <span
                className={cn(
                  'block h-full rounded-full transition-[width] duration-500',
                  over ? 'bg-destructive' : 'bg-emerald-500',
                )}
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              de <Private>{money(allowance.toNumber())}</Private> do dia
            </p>

            {groups.length > 1 && (
              <ScrollArea
                orientation="horizontal"
                className="scroll-bleed mt-5"
              >
                <div className="flex gap-2 py-0.5">
                  {groups.map((item) => (
                    <Button
                      key={item.group}
                      size="sm"
                      variant={
                        item.group === active.group ? 'glass' : 'glass-quiet'
                      }
                      aria-pressed={item.group === active.group}
                      onClick={() => {
                        setCompany(item.group);
                        setCycleStart(null);
                        setWallet(null);
                      }}
                    >
                      {groupName(item, cardName)}
                    </Button>
                  ))}
                </div>
              </ScrollArea>
            )}

            <GroupedSection className="mt-5 first:mt-5">
              <GroupedRow
                title="Próximo depósito"
                subtitle={
                  active.nextDeposit
                    ? `${fullDay(active.nextDeposit)}, ${
                        active.chosen ? 'escolhido por você' : 'previsão do app'
                      }`
                    : 'Sem previsão. Contando 30 dias.'
                }
                trailing={
                  <Button
                    size="sm"
                    variant="glass-quiet"
                    onClick={() => setChoosing(true)}
                  >
                    {active.nextDeposit ? 'Alterar' : 'Definir'}
                  </Button>
                }
              />
            </GroupedSection>

            <div className="mt-4 grid grid-cols-1 items-start gap-3 md:grid-cols-2">
              {wallets.map((item) => (
                <BenefitWalletCard
                  key={item.key}
                  benefit={item}
                  today={today}
                  counted={
                    !data.excluded.some(
                      (other) =>
                        other.kind === 'account' && other.key === item.key,
                    )
                  }
                  onCount={(include) => void count(item.key, include)}
                  onBalance={() => setAdjusting(item)}
                  onDeposit={() => setRecharging(item.key)}
                />
              ))}
            </div>
            <p className="mt-3 px-4 text-[13px] leading-snug text-muted-foreground">
              Ao lançar uma compra, escolha o benefício como forma de pagamento.
              Para editar ou remover, vá em Configurações, Bancos e cartões.
            </p>

            <div className="mt-8 mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">Extrato do ciclo</h2>
              {cycles.length > 1 && (
                <Select
                  value={cycle.start}
                  onValueChange={(value) => setCycleStart(value)}
                >
                  <SelectTrigger size="sm" aria-label="Ciclo">
                    <span>{cycleLabel(cycle)}</span>
                  </SelectTrigger>
                  <SelectContent className="w-auto min-w-(--anchor-width)">
                    {cycles.map((item) => (
                      <SelectItem key={item.start} value={item.start}>
                        {cycleLabel(item)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            {wallets.length > 1 && (
              <ScrollArea
                orientation="horizontal"
                className="scroll-bleed mb-3"
              >
                <div className="flex gap-2 py-0.5">
                  {[null, ...wallets].map((item) => {
                    const Icon = item && BENEFIT_ICON[item.type];
                    const key = item?.key ?? null;
                    return (
                      <Button
                        key={key ?? 'tudo'}
                        size="sm"
                        variant={wallet === key ? 'glass' : 'glass-quiet'}
                        aria-pressed={wallet === key}
                        onClick={() => setWallet(key)}
                      >
                        {Icon && <Icon />}
                        {!item
                          ? 'Tudo'
                          : cardName(item.key) === item.key
                            ? benefitName(item.type)
                            : cardName(item.key)}
                        <span className="tabular-nums opacity-70">
                          <Private>{money(spentIn(key))}</Private>
                        </span>
                      </Button>
                    );
                  })}
                </div>
              </ScrollArea>
            )}
            {visible.length ? (
              <div className="rounded-3xl border bg-card px-3 pt-1 pb-3">
                <ExpenseDayList
                  entries={visible}
                  cards={data.cards}
                  onOpen={(entry) =>
                    setSelected(
                      data.entries.find((item) => item.id === entry.id) ??
                        entry,
                    )
                  }
                />
              </div>
            ) : (
              <p className="rounded-3xl border bg-card p-6 text-center text-sm text-muted-foreground">
                Nenhum lançamento neste ciclo.
              </p>
            )}
          </>
        )}
      </div>
      {adding && data && (
        <AddBenefitDialog
          cards={data.cards}
          initialBrand={adding.brand}
          onClose={() => setAdding(null)}
          onSaved={load}
        />
      )}
      {recharging && (
        <RechargeDialog
          account={recharging}
          onClose={() => setRecharging(null)}
          onSaved={load}
        />
      )}
      {adjusting && (
        <AdjustBalanceDialog
          account={adjusting.key}
          balance={adjusting.balance}
          onClose={() => setAdjusting(null)}
          onSaved={load}
        />
      )}
      {choosing && active && (
        <NextDepositDialog
          benefit={active}
          onClose={() => setChoosing(false)}
          onSaved={load}
        />
      )}
      {selected && data && (
        <EntryDetails
          key={selected.id}
          entry={selected}
          cards={data.cards}
          onClose={() => setSelected(null)}
          onSaved={() => void load()}
          onRuleApplied={load}
          onDelete={async (id) => {
            const { error: failure } = await client
              .from('financial_entries')
              .delete()
              .eq('id', id);
            if (failure) throw new Error(failure.message);
            setSelected(null);
            await load();
          }}
        />
      )}
    </main>
  );
}
