'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Decimal from 'decimal.js';
import {
  Link2,
  Plus,
  Repeat2,
  Unlink,
  UserRound,
  UsersRound,
  ChevronDown,
} from 'lucide-react';
import { AppHeader } from '@/components/app-header';
import { NavigationBackButton } from '@/components/navigation-back-button';
import { CardName } from '@/components/card-name';
import { DateInput } from '@/components/date-input';
import { AccountSelect } from '@/components/account-select';
import { AddBankDialog } from '@/components/bank-dialogs';
import { ExpenseEntryDialog } from '@/components/expense-entry-dialog';
import { Private } from '@/components/private-value';
import { SubscriptionCard } from '@/components/subscriptions-card';
import {
  SubscriptionsDays,
  SubscriptionsFilterChips,
} from '@/components/subscriptions-filters';
import { SubscriptionsHero } from '@/components/subscriptions-hero';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { OTHER_PAYER_ACCOUNT } from '@/lib/financial-visualizations';
import type { RecurringExpense } from '@/lib/expense-insights';
import { saoDate } from '@/lib/expense-insights';
import type { FinancialEntry } from '@/lib/financial-tracker';
import { sortPaymentCardsByUsage, type PaymentCard } from '@/lib/payment-cards';
import {
  filterBoard,
  subscriptionBoard,
  type BoardFilter,
} from '@/lib/subscription-board';
import {
  matchSubscriptions,
  nameMatches,
  subscriptionPatch,
  subscriptionTerms,
  type SubscriptionMatch,
} from '@/lib/subscription-charges';
import { createClient } from '@/lib/supabase/client';
import { money } from '@/lib/money';
import { cn } from '@/lib/utils';

type Frequency = 'monthly' | 'yearly';
// A mesma conta que os gráficos separam do que saiu do bolso.
const OTHER_ACCOUNT = OTHER_PAYER_ACCOUNT;
const displayDate = (value: string) => value.split('-').reverse().join('/');
const chargeDay = (day: string, today: string) => (day < today ? day : today);
const emptyForm = () => ({
  id: '',
  merchant: '',
  amount: '',
  account: '',
  nextDate: saoDate(new Date()),
  category: 'Assinaturas',
  notes: '',
  frequency: 'monthly' as Frequency,
  paidByMe: true,
  active: true,
});

export function SubscriptionsCenter({
  userId,
  initialSubscriptions,
  cards,
  entries,
  initialError,
}: {
  userId: string;
  initialSubscriptions: RecurringExpense[];
  cards: PaymentCard[];
  entries: FinancialEntry[];
  initialError: string;
}) {
  const router = useRouter();
  const [subscriptions, setSubscriptions] = useState(initialSubscriptions);
  const [filter, setFilter] = useState<BoardFilter | null>(null);
  const [othersOpen, setOthersOpen] = useState(false);
  // Dia escolhido na faixa de dias: manda sobre o filtro de estado.
  const [day, setDay] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<RecurringExpense | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  // Lançamentos com o vínculo de assinatura atualizado na hora.
  const [entryList, setEntryList] = useState(entries);
  // Assinatura com o diálogo de cobranças aberto.
  const [linking, setLinking] = useState<RecurringExpense | null>(null);
  const [addingBank, setAddingBank] = useState(false);
  // Assinatura com a cobrança do ciclo sendo lançada.
  const [registering, setRegistering] = useState<RecurringExpense | null>(null);
  const sortedCards = useMemo(
    () =>
      sortPaymentCardsByUsage(
        cards,
        entries.map((entry) => entry.account),
      ),
    [cards, entries],
  );
  const today = saoDate(new Date());
  // Cobrança lançada de cada assinatura: dia pago de fato e a próxima.
  const matches = matchSubscriptions(
    subscriptions.filter((item) => item.active),
    entryList,
    today,
  );
  const board = subscriptionBoard(subscriptions, matches, today);
  // As pagas por outra pessoa ficam num menu recolhido no fim:
  // a grade e os filtros são só do que é da pessoa.
  const isMine = (entry: (typeof board.entries)[number]) =>
    entry.item.paid_by_me !== false;
  const mineEntries = board.entries.filter(isMine);
  const counts = Object.fromEntries(
    (['pending', 'paid', 'all', 'others', 'paused'] as const).map((value) => [
      value,
      value === 'others' ? 0 : filterBoard(mineEntries, value, null).length,
    ]),
  ) as Record<BoardFilter, number>;
  // Abre com todos os cartõezinhos à vista (os que faltam vêm primeiro).
  const activeFilter = filter && filter !== 'others' ? filter : 'all';
  const selectedDay =
    day && board.days.some((entry) => entry.day === day) ? day : null;
  const visible = filterBoard(mineEntries, activeFilter, selectedDay);
  // Escolheu um dia: o menu abre sozinho para mostrar as de outra pessoa dele.
  const othersShown = othersOpen || selectedDay !== null;
  const othersList = board.entries.filter(
    (entry) => !isMine(entry) && (!selectedDay || entry.day === selectedDay),
  );

  const renderCard = (entry: (typeof board.entries)[number]) => (
    <SubscriptionCard
      key={entry.item.id}
      entry={entry}
      match={matches.get(entry.item.id)}
      cards={cards}
      today={today}
      busy={busy}
      onEdit={() =>
        // O formulário abre com a próxima data pela última cobrança.
        edit({
          ...entry.item,
          next_date:
            matches.get(entry.item.id)?.nextDate ?? entry.item.next_date,
        })
      }
      onToggle={() => void update(entry.item, { active: !entry.item.active })}
      onCharges={() => setLinking(entry.item)}
      onRegister={
        entry.item.active &&
        isMine(entry) &&
        matches.get(entry.item.id)?.status !== 'paid'
          ? () => setRegistering(entry.item)
          : undefined
      }
      onDelete={() => setDeleting(entry.item)}
    />
  );

  const remove = async (item: RecurringExpense) => {
    setBusy(true);
    setError('');
    const { error: failure } = await createClient()
      .from('recurring_expenses')
      .delete()
      .eq('id', item.id)
      .eq('user_id', userId);
    if (failure) setError('Não foi possível excluir a assinatura.');
    else
      setSubscriptions((current) =>
        current.filter((row) => row.id !== item.id),
      );
    setBusy(false);
    setDeleting(null);
  };

  const edit = (item: RecurringExpense) => {
    setForm({
      id: item.id,
      merchant: item.merchant,
      amount: money(item.amount),
      account: item.paid_by_me === false ? '' : item.account,
      nextDate: item.next_date,
      category: item.category ?? 'Assinaturas',
      notes: item.notes ?? '',
      frequency: item.frequency ?? 'monthly',
      paidByMe: item.paid_by_me !== false,
      active: item.active,
    });
    setOpen(true);
  };
  const reload = async () => {
    const result = await createClient()
      .from('recurring_expenses')
      .select('*')
      .order('next_date');
    if (result.error) throw result.error;
    setSubscriptions((result.data ?? []) as RecurringExpense[]);
  };
  // Aplica na lista o que acabou de ser gravado, sem buscar tudo de novo.
  const patchLocal = (id: string, values: Partial<RecurringExpense>) =>
    setSubscriptions((current) =>
      current
        .map((item) => (item.id === id ? { ...item, ...values } : item))
        .sort((a, b) => a.next_date.localeCompare(b.next_date)),
    );
  const save = async (event: React.SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const numericAmount = new Decimal(
        form.amount.replace(/\D/g, '') || 0,
      ).div(100);
      if (!numericAmount.isPositive()) {
        setError('Informe um valor maior que zero.');
        return;
      }
      const amount = numericAmount.toFixed(2);
      const payload = {
        user_id: userId,
        merchant: form.merchant.trim(),
        account: form.paidByMe ? form.account : OTHER_ACCOUNT,
        amount,
        next_date: form.nextDate,
        billing_day: Number(form.nextDate.slice(-2)),
        paid_by_me: form.paidByMe,
        frequency: form.frequency,
        category: form.category.trim() || 'Assinaturas',
        notes: form.notes.trim() || null,
        active: form.active,
      };
      const db = createClient();
      const result = form.id
        ? await db
            .from('recurring_expenses')
            .update(payload)
            .eq('id', form.id)
            .eq('user_id', userId)
            .select('*')
            .single()
        : await db
            .from('recurring_expenses')
            .insert(payload)
            .select('*')
            .single();
      if (result.error) throw result.error;
      const saved = result.data as RecurringExpense;
      setSubscriptions((current) =>
        [...current.filter((item) => item.id !== saved.id), saved].sort(
          (a, b) => a.next_date.localeCompare(b.next_date),
        ),
      );
      setOpen(false);
      setForm(emptyForm());
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível salvar a assinatura. Tente novamente.',
      );
    } finally {
      setBusy(false);
    }
  };
  const update = async (item: RecurringExpense, values: object) => {
    if (busy) return;
    setBusy(true);
    setError('');
    // Muda na tela na hora; se a gravação falhar, volta ao que está no banco.
    patchLocal(item.id, values as Partial<RecurringExpense>);
    try {
      const result = await createClient()
        .from('recurring_expenses')
        .update(values)
        .eq('id', item.id)
        .eq('user_id', userId);
      if (result.error) throw result.error;
    } catch {
      await reload().catch(() => undefined);
      setError('Não foi possível atualizar a assinatura.');
    } finally {
      setBusy(false);
    }
  };

  /** A assinatura acompanha a última cobrança: data, dia e cartão. */
  const followCharge = async (
    item: RecurringExpense,
    nextEntries: FinancialEntry[],
  ) => {
    const match = matchSubscriptions([item], nextEntries, today).get(item.id);
    const patch = match ? subscriptionPatch(item, match) : {};
    if (!Object.keys(patch).length) return;
    const saved = await createClient()
      .from('recurring_expenses')
      .update(patch)
      .eq('id', item.id)
      .eq('user_id', userId);
    if (saved.error) throw saved.error;
    patchLocal(item.id, patch as Partial<RecurringExpense>);
  };

  /** Grava o vínculo (ou o desfaz) e acerta a data da assinatura. */
  const setLink = async (
    item: RecurringExpense,
    entry: FinancialEntry,
    linked: boolean,
  ) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const values = linked
        ? { recurring_expense_id: item.id, recurring_dismissed: false }
        : { recurring_expense_id: null, recurring_dismissed: true };
      const db = createClient();
      const result = await db
        .from('financial_entries')
        .update(values)
        .eq('id', entry.id)
        .eq('user_id', userId);
      if (result.error) throw result.error;
      const nextEntries = entryList.map((current) =>
        current.id === entry.id ? { ...current, ...values } : current,
      );
      setEntryList(nextEntries);
      await followCharge(item, nextEntries);
    } catch {
      setError('Não foi possível atualizar a cobrança.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-dvh overflow-x-clip bg-background pb-[max(2rem,env(safe-area-inset-bottom))]">
      <AppHeader onRefresh={() => router.refresh()} />
      <div className="app-container space-y-6 py-7 md:py-10">
        <NavigationBackButton />
        <section className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs tracking-[.18em] text-muted-foreground uppercase">
              Compromissos recorrentes
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">
              Assinaturas
            </h1>
          </div>
          <Button
            variant="glass"
            className="h-11 px-4"
            onClick={() => {
              setForm(emptyForm());
              setOpen(true);
            }}
          >
            <Plus /> Nova
            <span className="hidden sm:inline">assinatura</span>
          </Button>
        </section>

        {error && !subscriptions.length && (
          <p
            role="alert"
            className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        {!subscriptions.length ? (
          <section className="flex flex-col items-center rounded-3xl border border-dashed px-6 py-12 text-center">
            <Repeat2 className="size-7 text-muted-foreground" />
            <h2 className="mt-4 font-semibold">Nenhuma assinatura ainda</h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Cadastre o streaming, a academia ou o app que você paga todo mês
              para ver o que já caiu e quanto deixar reservado em cada cartão.
            </p>
            <Button
              variant="glass"
              className="mt-5 h-11 px-4"
              onClick={() => {
                setForm(emptyForm());
                setOpen(true);
              }}
            >
              <Plus /> Cadastrar assinatura
            </Button>
          </section>
        ) : (
          <>
            <SubscriptionsHero board={board} cards={cards} />

            <SubscriptionsDays
              days={board.days}
              month={board.month.month}
              today={today}
              selected={selectedDay}
              onSelect={setDay}
            />

            <section aria-labelledby="subscription-list" className="space-y-4">
              <h2 id="subscription-list" className="sr-only">
                Assinaturas
              </h2>
              <SubscriptionsFilterChips
                filter={activeFilter}
                counts={counts}
                day={selectedDay}
                onFilter={(value) => {
                  setFilter(value);
                  setDay(null);
                }}
                onClearDay={() => setDay(null)}
              />
              {error && (
                <p
                  role="alert"
                  className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
                >
                  {error}
                </p>
              )}
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {visible.map(renderCard)}
                {!visible.length && (
                  <div className="col-span-full rounded-3xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                    <Repeat2 className="mx-auto mb-3 size-6" />
                    {activeFilter === 'pending' && !selectedDay
                      ? 'Nada falta pagar neste mês.'
                      : 'Nenhuma assinatura sua neste filtro.'}
                  </div>
                )}
              </div>
              {othersList.length > 0 && (
                <div className="rounded-3xl border bg-card">
                  <Button
                    variant="ghost"
                    aria-expanded={othersShown}
                    aria-controls="subscriptions-others"
                    onClick={() => setOthersOpen((value) => !value)}
                    className="h-auto min-h-14 w-full justify-between rounded-3xl px-4 py-3 text-left"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <UsersRound className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">
                          Pagas por outra pessoa · {othersList.length}
                        </span>
                        <span className="block text-xs font-normal text-muted-foreground">
                          Não entram nas suas contas
                        </span>
                      </span>
                    </span>
                    <ChevronDown
                      className={cn(
                        'size-4 shrink-0 transition-transform motion-reduce:transition-none',
                        othersShown && 'rotate-180',
                      )}
                    />
                  </Button>
                  {othersShown && (
                    <div
                      id="subscriptions-others"
                      className="grid gap-3 px-3 pb-3 md:grid-cols-2 xl:grid-cols-3"
                    >
                      {othersList.map(renderCard)}
                    </div>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(value) => {
          if (!value && !busy) setDeleting(null);
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir assinatura?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-medium text-foreground capitalize">
                {deleting?.merchant}
              </span>
              {deleting && (
                <>
                  {' · '}
                  <Private>{money(deleting.amount)}</Private>
                </>
              )}
              {' — '}
              some da lista e das previsões. As compras já lançadas ficam. Não
              dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="glass-destructive"
              disabled={busy}
              onClick={() => deleting && void remove(deleting)}
            >
              {busy ? 'Excluindo…' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {registering && (
        <ExpenseEntryDialog
          cards={sortedCards}
          initial={{
            description: registering.merchant,
            amount: registering.amount,
            category: registering.category ?? 'Assinaturas',
            account: registering.account,
            // O dia da cobrança, se já passou; senão, hoje.
            day: chargeDay(
              matches.get(registering.id)?.nextDate ?? registering.next_date,
              today,
            ),
            recurringId: registering.id,
          }}
          onClose={() => setRegistering(null)}
          onSaved={(created) => {
            const nextEntries = [...created, ...entryList];
            setEntryList(nextEntries);
            void followCharge(registering, nextEntries).catch(() =>
              setError(
                'A cobrança foi lançada, mas a próxima data não mudou. Atualize a tela.',
              ),
            );
          }}
        />
      )}

      <ChargesDialog
        item={linking}
        match={linking ? matches.get(linking.id) : undefined}
        entries={entryList}
        today={today}
        busy={busy}
        onLink={(entry, linked) =>
          linking && void setLink(linking, entry, linked)
        }
        onClose={() => setLinking(null)}
      />

      {addingBank && (
        <AddBankDialog
          cards={cards}
          onClose={() => setAddingBank(false)}
          onSaved={() => router.refresh()}
        />
      )}
      <Dialog open={open && !addingBank} onOpenChange={setOpen}>
        <DialogContent className="max-h-[min(46rem,calc(100dvh-2rem))] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {form.id ? 'Editar assinatura' : 'Nova assinatura'}
            </DialogTitle>
            <DialogDescription>
              Cadastre a previsão sem criar uma compra real.
            </DialogDescription>
          </DialogHeader>
          <form id="subscription-form" onSubmit={save} className="grid gap-5">
            <label htmlFor="subscription-name" className="grid gap-2 text-sm">
              Nome
              <Input
                id="subscription-name"
                required
                maxLength={160}
                value={form.merchant}
                onChange={(e) => setForm({ ...form, merchant: e.target.value })}
                placeholder="Ex.: Netflix"
              />
            </label>
            <label htmlFor="subscription-amount" className="grid gap-2 text-sm">
              Valor
              <Input
                id="subscription-amount"
                required
                inputMode="numeric"
                value={form.amount}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 15);
                  setForm({
                    ...form,
                    amount: digits ? money(new Decimal(digits).div(100)) : '',
                  });
                }}
                placeholder="R$ 0,00"
              />
            </label>
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm">Quem paga?</legend>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={form.paidByMe ? 'default' : 'outline'}
                  onClick={() => setForm({ ...form, paidByMe: true })}
                >
                  <UserRound /> Pago por mim
                </Button>
                <Button
                  type="button"
                  variant={!form.paidByMe ? 'default' : 'outline'}
                  onClick={() =>
                    setForm({ ...form, paidByMe: false, account: '' })
                  }
                >
                  <UsersRound /> Outra pessoa
                </Button>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {form.paidByMe
                  ? 'Entra nas suas previsões, no calendário e no simulador.'
                  : 'Fica visível somente nesta tela e não altera seus números.'}
              </p>
            </fieldset>
            {form.paidByMe && (
              <label
                htmlFor="subscription-account"
                className="grid gap-2 text-sm"
              >
                Cartão ou conta
                {sortedCards.length ? (
                  <AccountSelect
                    id="subscription-account"
                    value={form.account}
                    placeholder="Escolha o cartão ou a conta"
                    options={sortedCards.map((card) => ({
                      account: card.account,
                      bankId: card.bank_id,
                    }))}
                    onChange={(account) => setForm({ ...form, account })}
                  />
                ) : (
                  <Button
                    type="button"
                    id="subscription-account"
                    variant="glass-quiet"
                    onClick={() => setAddingBank(true)}
                  >
                    <Plus /> Adicionar banco
                  </Button>
                )}
              </label>
            )}
            <div className="grid gap-5 sm:grid-cols-2">
              <label
                htmlFor="subscription-frequency"
                className="grid gap-2 text-sm"
              >
                Frequência
                <Select
                  value={form.frequency}
                  onValueChange={(frequency) =>
                    frequency &&
                    setForm({ ...form, frequency: frequency as Frequency })
                  }
                >
                  <SelectTrigger id="subscription-frequency" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Mensal</SelectItem>
                    <SelectItem value="yearly">Anual</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <div className="grid gap-2 text-sm">
                Próxima cobrança
                <DateInput
                  id="subscription-next-date"
                  value={form.nextDate}
                  onValueChange={(nextDate) => setForm({ ...form, nextDate })}
                />
              </div>
            </div>
            <label
              htmlFor="subscription-category"
              className="grid gap-2 text-sm"
            >
              Categoria
              <Input
                id="subscription-category"
                required
                maxLength={80}
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              />
            </label>
            <label htmlFor="subscription-notes" className="grid gap-2 text-sm">
              Observação (opcional)
              <Input
                id="subscription-notes"
                maxLength={500}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Plano, compartilhamento ou lembrete"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </form>
          <DialogFooter>
            <Button
              type="submit"
              variant="glass"
              form="subscription-form"
              disabled={
                busy ||
                !form.merchant.trim() ||
                !form.amount ||
                (form.paidByMe && !form.account)
              }
            >
              {busy ? 'Salvando…' : 'Salvar assinatura'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

/**
 * As cobranças vinculadas (desfazer) e as compras parecidas dos últimos
 * meses (vincular), para quando o nome lançado não lembra a assinatura.
 */
function ChargesDialog({
  item,
  match,
  entries,
  today,
  busy,
  onLink,
  onClose,
}: {
  item: RecurringExpense | null;
  match?: SubscriptionMatch;
  entries: FinancialEntry[];
  today: string;
  busy: boolean;
  onLink: (entry: FinancialEntry, linked: boolean) => void;
  onClose: () => void;
}) {
  const linkedIds = new Set(match?.charges.map((charge) => charge.id));
  const linked = entries.filter((entry) => linkedIds.has(entry.id));
  const since = new Date(Date.parse(`${today}T12:00:00Z`) - 120 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const terms = item ? subscriptionTerms(item) : [];
  const expected = item ? new Decimal(item.amount) : new Decimal(0);
  const candidates = item
    ? entries
        .filter(
          (entry) =>
            entry.entry_type === 'expense' &&
            !linkedIds.has(entry.id) &&
            !entry.recurring_expense_id &&
            !entry.installment_group_id &&
            saoDate(entry.occurred_at) >= since,
        )
        .map((entry) => ({
          entry,
          named: nameMatches(terms, entry),
          gap: new Decimal(entry.amount).minus(expected).abs().toNumber(),
        }))
        .filter(
          ({ named, gap }) => named || gap <= expected.times(0.3).toNumber(),
        )
        .sort((a, b) => Number(b.named) - Number(a.named) || a.gap - b.gap)
        .slice(0, 12)
        .map(({ entry }) => entry)
    : [];
  const row = (entry: FinancialEntry, isLinked: boolean) => (
    <li
      key={entry.id}
      className="flex items-center gap-3 border-b border-border/50 py-2.5 last:border-0"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{entry.description}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {displayDate(saoDate(entry.occurred_at))} ·{' '}
          <CardName account={entry.account} />
        </p>
      </div>
      <span className="shrink-0 text-sm tabular-nums">
        {money(entry.amount)}
      </span>
      <Button
        size="sm"
        variant={isLinked ? 'ghost' : 'outline'}
        disabled={busy}
        aria-label={`${isLinked ? 'Desvincular' : 'Vincular'} ${entry.description}`}
        onClick={() => onLink(entry, !isLinked)}
      >
        {isLinked ? <Unlink /> : <Link2 />}
        <span className="hidden sm:inline">
          {isLinked ? 'Desvincular' : 'Vincular'}
        </span>
      </Button>
    </li>
  );
  return (
    <Dialog open={item !== null} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[min(46rem,calc(100dvh-2rem))] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Cobranças de {item?.merchant}</DialogTitle>
          <DialogDescription>
            Os gastos que pagaram esta assinatura. O Vetra liga sozinho os que
            reconhece; aqui você corrige.
          </DialogDescription>
        </DialogHeader>
        <section>
          <h3 className="text-sm font-semibold">Vinculadas</h3>
          {linked.length ? (
            <ul className="mt-1">{linked.map((entry) => row(entry, true))}</ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              Nenhuma cobrança vinculada ainda.
            </p>
          )}
        </section>
        <section>
          <h3 className="text-sm font-semibold">
            Parecidas nos últimos 4 meses
          </h3>
          {candidates.length ? (
            <ul className="mt-1">
              {candidates.map((entry) => row(entry, false))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              Nenhuma compra com nome ou valor parecido.
            </p>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
