'use client';

import { isMoneyAccount } from '@/lib/benefits';
import Decimal from 'decimal.js';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AccountSelect } from '@/components/account-select';
import { AddBankDialog } from '@/components/bank-dialogs';
import { useCardName } from '@/components/card-name';
import { DateInput } from '@/components/date-input';
import { Private } from '@/components/private-value';
import { TimeInput } from '@/components/time-input';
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
import { localMinute, momentOf } from '@/lib/entry-moment';
import { EXPENSE_CATEGORIES } from '@/lib/expense-categories';
import type { FinancialEntry } from '@/lib/financial-tracker';
import { INCOME_CATEGORIES } from '@/lib/income';
import { refreshWidgetsOnce } from '@/lib/manual-refresh';
import { normalizeMerchant } from '@/lib/merchant-names';
import { money } from '@/lib/money';
import { maskMoney, moneyOf } from '@/lib/money-input';
import { isCreditCard, type PaymentCard } from '@/lib/payment-cards';
import { createClient } from '@/lib/supabase/client';
import { sessionUser } from '@/lib/supabase/session-user';

/* Novo lançamento: gasto (à vista ou parcelado), entrada ou transferência
   entre contas da própria pessoa. */

export type EntryMode = 'expense' | 'income' | 'transfer';

const MODES: { value: EntryMode; label: string }[] = [
  { value: 'expense', label: 'Gasto' },
  { value: 'income', label: 'Entrada' },
  { value: 'transfer', label: 'Transferência' },
];

/** Dinheiro que voltou de uma compra: única entrada que cai num cartão. */
const REFUND = 'Estorno';
const MAX_INSTALLMENTS = 24;

const optionsOf = (cards: PaymentCard[]) =>
  cards.map((card) => ({ account: card.account, bankId: card.bank_id }));

function CategorySelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={(next) => next && onChange(next)}>
      <SelectTrigger id="entry-category" className="h-11 w-full min-w-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        side="bottom"
        alignItemWithTrigger={false}
        className="max-h-[min(16rem,var(--available-height))] overflow-y-auto"
      >
        {options.map((item) => (
          <SelectItem key={item} value={item}>
            {item}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ExpenseEntryDialog({
  cards,
  onClose,
  onSaved,
  initial,
}: {
  cards: PaymentCard[];
  onClose: () => void;
  /** Os lançamentos criados; vazio numa transferência. */
  onSaved?: (entries: FinancialEntry[]) => void;
  /** Já preenchido: a cobrança de uma assinatura. */
  initial?: {
    description: string;
    amount: number | string;
    category: string;
    account: string;
    day: string;
    recurringId?: string;
  };
}) {
  const cardName = useCardName();
  const supabase = useMemo(() => createClient(), []);
  // Um banco cadastrado aqui dentro entra na lista na hora.
  const [known, setKnown] = useState(cards);
  const [adding, setAdding] = useState(false);
  const [mode, setMode] = useState<EntryMode>('expense');
  const [amount, setAmount] = useState(initial ? money(initial.amount) : '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [category, setCategory] = useState(initial?.category ?? 'Outros');
  const [incomeCategory, setIncomeCategory] = useState<string>('Salário');
  // Categoria escolhida à mão vira a regra daquele lugar.
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [account, setAccount] = useState(
    initial?.account ?? cards[0]?.account ?? '',
  );
  const [target, setTarget] = useState('');
  const [installments, setInstallments] = useState(1);
  const [occurredAt, setOccurredAt] = useState(() =>
    initial ? `${initial.day}T${localMinute().slice(11)}` : localMinute(),
  );
  const [touched, setTouched] = useState(!!initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const accounts = known.filter(isMoneyAccount);
  const usable =
    mode === 'expense' || (mode === 'income' && incomeCategory === REFUND)
      ? known
      : accounts;
  const options = optionsOf(usable);
  const selected = usable.find((card) => card.account === account) ?? usable[0];
  const others = accounts.filter((card) => card.account !== selected?.account);
  const destination =
    others.find((card) => card.account === target) ?? others[0];
  const onCard = !!selected && isCreditCard(selected);
  const value = moneyOf(amount);
  const parcels = mode === 'expense' && onCard ? installments : 1;
  // A primeira parcela leva os centavos que sobram, como nos bancos.
  const first = value
    ? value.div(parcels).toDecimalPlaces(2, Decimal.ROUND_UP)
    : null;
  const moment = momentOf(occurredAt, touched);
  /** Lançamento de antes do saldo informado não mexe no saldo. */
  const beforeBalance =
    !!selected?.opening_at &&
    Date.parse(moment) < Date.parse(selected.opening_at);

  const change = (next: string) => {
    setTouched(true);
    setOccurredAt(next);
  };

  async function reloadBanks() {
    const { data } = await supabase
      .from('payment_cards')
      .select('*')
      .order('created_at');
    const next = (data ?? []) as PaymentCard[];
    const fresh = next.find(
      (card) => !known.some((item) => item.account === card.account),
    );
    setKnown(next);
    if (fresh) setAccount(fresh.account);
  }

  async function createEntries(userId: string): Promise<FinancialEntry[]> {
    const name =
      mode === 'expense' ? normalizeMerchant(description) : description.trim();
    if (parcels > 1) {
      const { data, error: failure } = await supabase.rpc(
        'create_installment_purchase',
        {
          p_total_amount: value!.toFixed(2),
          p_description: name,
          p_category: category,
          p_account: selected!.account,
          p_occurred_at: moment,
          p_installments: parcels,
        },
      );
      if (failure) throw failure;
      return (data ?? []) as FinancialEntry[];
    }
    const { data, error: failure } = await supabase
      .from('financial_entries')
      .insert({
        user_id: userId,
        entry_type: mode,
        amount: value!.toFixed(2),
        description: name,
        category: mode === 'expense' ? category : incomeCategory,
        account: selected!.account,
        occurred_at: moment,
        source: 'manual',
        ...(initial?.recurringId && {
          recurring_expense_id: initial.recurringId,
        }),
      })
      .select('*');
    if (failure) throw failure;
    return (data ?? []) as FinancialEntry[];
  }

  async function save(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!value || value.lte(0)) return setError('Informe o valor.');
    if (mode !== 'transfer' && !description.trim())
      return setError(
        mode === 'expense' ? 'Informe onde foi o gasto.' : 'Informe a origem.',
      );
    if (!selected) return setError('Escolha a conta.');
    if (mode === 'transfer' && !destination)
      return setError('Escolha a conta que recebe.');
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(occurredAt))
      return setError('Confira a data e a hora.');
    setBusy(true);
    setError('');
    try {
      const user = await sessionUser(supabase);
      if (!user) throw new Error('Sua sessão expirou. Entre de novo.');
      if (mode === 'transfer') {
        const { error: failure } = await supabase
          .from('account_transfers')
          .insert({
            user_id: user.id,
            from_account: selected.account,
            to_account: destination!.account,
            amount: value.toFixed(2),
            occurred_at: moment,
          });
        if (failure) throw new Error('Não foi possível salvar. Tente de novo.');
        onSaved?.([]);
      } else {
        const created = await createEntries(user.id).catch(() => {
          throw new Error('Não foi possível salvar. Tente de novo.');
        });
        if (mode === 'expense' && categoryTouched && category !== 'Outros')
          await supabase.from('merchant_rules').upsert(
            {
              user_id: user.id,
              merchant:
                normalizeMerchant(description).toLocaleLowerCase('pt-BR'),
              category,
            },
            { onConflict: 'user_id,merchant' },
          );
        onSaved?.(created);
      }
      void refreshWidgetsOnce();
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Não foi possível salvar.',
      );
      setBusy(false);
    }
  }

  if (adding)
    return (
      <AddBankDialog
        cards={known}
        onClose={() => setAdding(false)}
        onSaved={reloadBanks}
      />
    );

  const missing =
    mode === 'transfer' ? accounts.length < 2 : usable.length === 0;

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <form onSubmit={save} className="min-w-0">
          <DialogHeader>
            <DialogTitle>
              {initial ? 'Registrar cobrança' : 'Novo lançamento'}
            </DialogTitle>
            <DialogDescription>
              {mode === 'transfer'
                ? 'Entre as suas contas: não conta como gasto nem como entrada.'
                : mode === 'income'
                  ? 'O que caiu na sua conta: salário, Pix recebido, reembolso.'
                  : 'O que você gastou, no cartão ou na conta.'}
            </DialogDescription>
          </DialogHeader>
          {!initial && (
            <fieldset className="mt-4 flex flex-wrap gap-2">
              <legend className="sr-only">Tipo de lançamento</legend>
              {MODES.map((item) => (
                <Button
                  key={item.value}
                  type="button"
                  size="sm"
                  variant={mode === item.value ? 'glass' : 'glass-quiet'}
                  aria-pressed={mode === item.value}
                  onClick={() => {
                    setMode(item.value);
                    setError('');
                  }}
                >
                  {item.label}
                </Button>
              ))}
            </fieldset>
          )}
          {missing ? (
            <div className="my-6 rounded-2xl border border-dashed p-5 text-center">
              <p className="text-sm font-medium">
                {mode === 'transfer'
                  ? 'A transferência precisa de duas contas'
                  : mode === 'income'
                    ? 'Adicione uma conta para receber a entrada'
                    : 'Adicione um banco para lançar o gasto'}
              </p>
              <Button
                type="button"
                variant="glass"
                className="mt-4"
                onClick={() => setAdding(true)}
              >
                <Plus />
                Adicionar banco
              </Button>
            </div>
          ) : (
            <>
              <div className="my-5 grid gap-4 text-sm">
                <div className="grid gap-2">
                  <label htmlFor="entry-amount">
                    {parcels > 1 ? 'Valor total da compra' : 'Valor'}
                  </label>
                  <Input
                    id="entry-amount"
                    inputMode="numeric"
                    autoComplete="off"
                    className="h-11 text-lg font-semibold tabular-nums"
                    placeholder="R$ 0,00"
                    value={amount}
                    onChange={(event) =>
                      setAmount(maskMoney(event.target.value))
                    }
                  />
                </div>
                {mode !== 'transfer' && (
                  <div className="grid gap-2">
                    <label htmlFor="entry-description">
                      {mode === 'expense' ? 'Onde foi' : 'De onde veio'}
                    </label>
                    <Input
                      id="entry-description"
                      maxLength={160}
                      className="h-11"
                      placeholder={
                        mode === 'expense' ? 'Ex.: Mercado' : 'Ex.: Salário'
                      }
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                    />
                  </div>
                )}
                <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                  {mode !== 'transfer' && (
                    <div className="grid min-w-0 content-start gap-2">
                      <label htmlFor="entry-category">Categoria</label>
                      {mode === 'expense' ? (
                        <CategorySelect
                          value={category}
                          options={[
                            ...new Set([category, ...EXPENSE_CATEGORIES]),
                          ].sort(
                            (a, b) =>
                              Number(a === 'Outros') - Number(b === 'Outros'),
                          )}
                          onChange={(next) => {
                            setCategoryTouched(true);
                            setCategory(next);
                          }}
                        />
                      ) : (
                        <CategorySelect
                          value={incomeCategory}
                          options={[...INCOME_CATEGORIES, REFUND]}
                          onChange={setIncomeCategory}
                        />
                      )}
                    </div>
                  )}
                  <div className="grid min-w-0 content-start gap-2">
                    <label htmlFor="entry-account">
                      {mode === 'expense'
                        ? 'Cartão ou conta'
                        : mode === 'income'
                          ? 'Caiu em'
                          : 'Sai de'}
                    </label>
                    <AccountSelect
                      id="entry-account"
                      value={selected?.account ?? ''}
                      options={options}
                      onChange={setAccount}
                    />
                  </div>
                  {mode === 'transfer' && (
                    <div className="grid min-w-0 content-start gap-2">
                      <label htmlFor="entry-target">Vai para</label>
                      <AccountSelect
                        id="entry-target"
                        value={destination?.account ?? ''}
                        options={optionsOf(others)}
                        onChange={setTarget}
                      />
                    </div>
                  )}
                </div>
                {mode === 'expense' && onCard && !initial && (
                  <div className="grid gap-2">
                    <label htmlFor="entry-installments">Pagamento</label>
                    <Select
                      value={String(installments)}
                      onValueChange={(next) =>
                        next && setInstallments(Number(next))
                      }
                    >
                      <SelectTrigger
                        id="entry-installments"
                        className="h-11 w-full"
                      >
                        <span>
                          {installments === 1
                            ? 'À vista'
                            : `${installments} parcelas`}
                        </span>
                      </SelectTrigger>
                      <SelectContent
                        side="bottom"
                        alignItemWithTrigger={false}
                        className="max-h-[min(16rem,var(--available-height))] overflow-y-auto"
                      >
                        {Array.from(
                          { length: MAX_INSTALLMENTS },
                          (_, index) => index + 1,
                        ).map((count) => (
                          <SelectItem key={count} value={String(count)}>
                            {count === 1 ? 'À vista' : `${count} parcelas`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {parcels > 1 && first && (
                      <p className="text-xs text-muted-foreground">
                        {parcels} parcelas de <Private>{money(first)}</Private>,
                        uma em cada fatura.
                      </p>
                    )}
                  </div>
                )}
                <div className="grid min-w-0 grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-3">
                  <div className="grid min-w-0 content-start gap-2">
                    <label htmlFor="entry-date">Data</label>
                    <DateInput
                      id="entry-date"
                      value={occurredAt.slice(0, 10)}
                      onValueChange={(day) =>
                        change(`${day}T${occurredAt.slice(11)}`)
                      }
                    />
                  </div>
                  <div className="grid min-w-0 content-start gap-2">
                    <label htmlFor="entry-time">Hora</label>
                    <TimeInput
                      id="entry-time"
                      value={occurredAt.slice(11)}
                      onValueChange={(time) =>
                        change(`${occurredAt.slice(0, 10)}T${time}`)
                      }
                    />
                  </div>
                </div>
                {beforeBalance && (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    É de antes do saldo que você informou em{' '}
                    {selected && cardName(selected.account)}: entra no extrato,
                    mas o saldo não muda.
                  </p>
                )}
              </div>
              {error && (
                <p role="alert" className="mb-3 text-sm text-destructive">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button type="submit" variant="glass" disabled={busy}>
                  {busy ? 'Salvando…' : 'Salvar'}
                </Button>
              </DialogFooter>
            </>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
