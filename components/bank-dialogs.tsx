'use client';

import { ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import { BrandPicker } from '@/components/brand-picker';
import { CardName } from '@/components/card-name';
import { PaymentCardIcon } from '@/components/payment-card-icon';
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
import { Checkbox } from '@/components/ui/checkbox';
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
import { Switch } from '@/components/ui/switch';
import { bankName, type BankId } from '@/lib/banks';
import { BENEFIT_TYPES } from '@/lib/benefits';
import { suggestedClosingDay } from '@/lib/card-billing';
import type { CardCycle } from '@/lib/expense-insights';
import { freeName, openingDay } from '@/lib/manual-cards';
import { refreshWidgetsOnce } from '@/lib/manual-refresh';
import { maskMoney, moneyField, moneyOf } from '@/lib/money-input';
import { isCreditCard, type PaymentCard } from '@/lib/payment-cards';
import { NICKNAME_MAX, nicknameError, setNickname } from '@/lib/card-nicknames';
import { createClient } from '@/lib/supabase/client';
import { sessionUser } from '@/lib/supabase/session-user';

/* Cadastro manual de bancos: escolher o banco, informar o saldo da conta e/ou
   as datas e o limite do cartão, e depois editar, ajustar o saldo ou remover. */

const dayOf = (text: string) => {
  const day = Number(text);
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
};
const digits = (text: string) => text.replace(/\D/g, '').slice(0, 2);

type CardDraft = { closing: string; due: string; limit: string };
type BalanceDraft = { amount: string; negative: boolean };

const signed = ({ amount, negative }: BalanceDraft) => {
  const value = moneyOf(amount);
  return value ? (negative ? value.negated() : value).toFixed(2) : '0.00';
};

function BalanceFields({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: BalanceDraft;
  onChange: (value: BalanceDraft) => void;
}) {
  return (
    <div className="grid gap-2 text-sm">
      <label htmlFor={id}>{label}</label>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        placeholder="R$ 0,00"
        value={value.amount}
        onChange={(event) =>
          onChange({ ...value, amount: maskMoney(event.target.value) })
        }
        className="h-11 tabular-nums"
      />
      <div className="flex items-center gap-2.5">
        <Checkbox
          id={`${id}-negative`}
          checked={value.negative}
          onCheckedChange={(checked) =>
            onChange({ ...value, negative: checked === true })
          }
        />
        <label
          htmlFor={`${id}-negative`}
          className="text-xs text-muted-foreground"
        >
          A conta está negativa
        </label>
      </div>
    </div>
  );
}

function CardFields({
  bank,
  value,
  onChange,
}: {
  bank: BankId;
  value: CardDraft;
  onChange: (value: CardDraft) => void;
}) {
  const closing = dayOf(value.closing);
  const due = dayOf(value.due);
  const suggestion =
    due && !value.closing ? suggestedClosingDay(bank, due) : null;
  return (
    <div className="grid gap-4 text-sm">
      <div className="grid grid-cols-2 gap-3">
        <div className="grid content-start gap-2">
          <label htmlFor="card-due">Vence dia</label>
          <Input
            id="card-due"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Ex.: 10"
            value={value.due}
            onChange={(event) =>
              onChange({ ...value, due: digits(event.target.value) })
            }
            className="h-11 tabular-nums"
          />
        </div>
        <div className="grid content-start gap-2">
          <label htmlFor="card-closing">Fecha dia</label>
          <Input
            id="card-closing"
            inputMode="numeric"
            autoComplete="off"
            placeholder={suggestion ? `Ex.: ${suggestion}` : 'Ex.: 3'}
            value={value.closing}
            onChange={(event) =>
              onChange({ ...value, closing: digits(event.target.value) })
            }
            className="h-11 tabular-nums"
          />
        </div>
      </div>
      {suggestion ? (
        <div className="-mt-1 flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            Costuma fechar no dia {suggestion}. Confira no app do banco.
          </span>
          <Button
            type="button"
            size="sm"
            variant="glass-quiet"
            onClick={() => onChange({ ...value, closing: String(suggestion) })}
          >
            Usar
          </Button>
        </div>
      ) : (
        closing && (
          <p className="-mt-1 text-xs text-muted-foreground">
            Compras a partir do dia {openingDay(closing)} entram na fatura
            seguinte.
          </p>
        )
      )}
      <div className="grid gap-2">
        <label htmlFor="card-limit">Limite total (opcional)</label>
        <Input
          id="card-limit"
          inputMode="numeric"
          autoComplete="off"
          placeholder="R$ 0,00"
          value={value.limit}
          onChange={(event) =>
            onChange({ ...value, limit: maskMoney(event.target.value) })
          }
          className="h-11 tabular-nums"
        />
      </div>
    </div>
  );
}

/** Mensagem da função do banco (já em português) ou uma genérica. */
const failure = (error: { message?: string } | null, fallback: string) =>
  error?.message && /^(Já existe|Dê um nome|O )/.test(error.message)
    ? error.message
    : fallback;

/** Novo banco: escolher no acervo, depois a conta e/ou o cartão. */
export function AddBankDialog({
  cards,
  onClose,
  onSaved,
}: {
  cards: PaymentCard[];
  onClose: () => void;
  onSaved?: () => void | Promise<unknown>;
}) {
  const [bank, setBank] = useState<BankId | null>(null);
  const [withAccount, setWithAccount] = useState(true);
  const [withCard, setWithCard] = useState(false);
  const [accountName, setAccountName] = useState('');
  const [cardName, setCardName] = useState('');
  const [balance, setBalance] = useState<BalanceDraft>({
    amount: '',
    negative: false,
  });
  const [card, setCard] = useState<CardDraft>({
    closing: '',
    due: '',
    limit: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function pick(next: BankId) {
    const base = next === 'other' ? '' : bankName(next);
    setBank(next);
    setAccountName(base && freeName(base, cards));
    setCardName(base && freeName(`Cartão ${base}`, cards));
    setError('');
  }

  async function save(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bank || busy) return;
    const account = accountName.trim();
    const cardLabel = cardName.trim();
    const taken = (name: string) => cards.some((item) => item.account === name);
    if (!withAccount && !withCard)
      return setError('Ligue a conta, o cartão ou os dois.');
    if (withAccount && !account) return setError('Dê um nome à conta.');
    if (withCard && !cardLabel) return setError('Dê um nome ao cartão.');
    if (withAccount && withCard && account === cardLabel)
      return setError('A conta e o cartão precisam de nomes diferentes.');
    if (withAccount && taken(account))
      return setError(`Já existe "${account}". Escolha outro nome.`);
    if (withCard && taken(cardLabel))
      return setError(`Já existe "${cardLabel}". Escolha outro nome.`);
    const closing = dayOf(card.closing);
    const due = dayOf(card.due);
    if (withCard && (!closing || !due))
      return setError('Informe o vencimento e o fechamento, de 1 a 31.');
    setBusy(true);
    setError('');
    const client = createClient();
    try {
      const user = await sessionUser(client);
      if (!user) throw new Error('Sua sessão expirou. Entre de novo.');
      if (withCard) {
        const { error: cardError } = await client.rpc('save_card', {
          p_account: cardLabel,
          p_bank: bank,
          p_closing: closing,
          p_due: due,
          p_limit: moneyOf(card.limit)?.toNumber() ?? null,
        });
        if (cardError)
          throw new Error(
            failure(cardError, 'Não foi possível salvar o cartão.'),
          );
      }
      if (withAccount) {
        const { error: accountError } = await client
          .from('payment_cards')
          .insert({
            user_id: user.id,
            account,
            bank_id: bank,
            kind: 'account',
            opening_balance: signed(balance),
            opening_at: new Date().toISOString(),
          });
        if (accountError) {
          // Tudo ou nada: sem a conta, o cartão recém-criado também sai.
          if (withCard)
            await client.rpc('remove_account', { p_account: cardLabel });
          throw new Error('Não foi possível salvar a conta. Tente de novo.');
        }
      }
      await onSaved?.();
      void refreshWidgetsOnce();
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Não foi possível salvar.',
      );
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="p-5 sm:max-w-md">
        {!bank ? (
          <>
            <DialogHeader>
              <DialogTitle>Qual é o banco?</DialogTitle>
              <DialogDescription>
                O Vetra não se conecta ao banco: você informa os valores.
              </DialogDescription>
            </DialogHeader>
            <BrandPicker onPick={pick} />
          </>
        ) : (
          <form onSubmit={save} className="min-w-0">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3">
                <PaymentCardIcon bankId={bank} />
                {bank === 'other' ? 'Outro banco' : bankName(bank)}
              </DialogTitle>
              <DialogDescription>
                Não informe senha, número da conta nem do cartão.
              </DialogDescription>
            </DialogHeader>
            <div className="my-5 grid gap-4">
              <section className="grid gap-4 rounded-2xl border p-4">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="with-account" className="text-sm font-medium">
                    Conta
                    <span className="block text-xs font-normal text-muted-foreground">
                      Débito, Pix ou dinheiro
                    </span>
                  </label>
                  <Switch
                    id="with-account"
                    checked={withAccount}
                    onCheckedChange={setWithAccount}
                  />
                </div>
                {withAccount && (
                  <>
                    <div className="grid gap-2 text-sm">
                      <label htmlFor="new-account-name">Nome da conta</label>
                      <Input
                        id="new-account-name"
                        maxLength={80}
                        value={accountName}
                        onChange={(event) => setAccountName(event.target.value)}
                        placeholder="Ex.: Carteira"
                        className="h-11"
                      />
                    </div>
                    <BalanceFields
                      id="new-account-balance"
                      label="Saldo de agora"
                      value={balance}
                      onChange={setBalance}
                    />
                  </>
                )}
              </section>
              <section className="grid gap-4 rounded-2xl border p-4">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="with-card" className="text-sm font-medium">
                    Cartão de crédito
                    <span className="block text-xs font-normal text-muted-foreground">
                      Compras vão para a fatura
                    </span>
                  </label>
                  <Switch
                    id="with-card"
                    checked={withCard}
                    onCheckedChange={setWithCard}
                  />
                </div>
                {withCard && (
                  <>
                    <div className="grid gap-2 text-sm">
                      <label htmlFor="new-card-name">Nome do cartão</label>
                      <Input
                        id="new-card-name"
                        maxLength={80}
                        value={cardName}
                        onChange={(event) => setCardName(event.target.value)}
                        placeholder="Ex.: Cartão da loja"
                        className="h-11"
                      />
                    </div>
                    <CardFields bank={bank} value={card} onChange={setCard} />
                  </>
                )}
              </section>
            </div>
            {error && (
              <p role="alert" className="mb-4 text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="glass-quiet"
                disabled={busy}
                onClick={() => setBank(null)}
              >
                <ChevronLeft />
                Outro banco
              </Button>
              <Button type="submit" variant="glass" disabled={busy}>
                {busy ? 'Salvando…' : 'Adicionar'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Acerta o saldo de uma conta: o valor digitado passa a valer de agora. */
export function AdjustBalanceDialog({
  account,
  balance,
  onClose,
  onSaved,
}: {
  account: string;
  balance: number;
  onClose: () => void;
  onSaved?: () => void | Promise<unknown>;
}) {
  const [value, setValue] = useState<BalanceDraft>({
    amount: moneyField(balance),
    negative: balance < 0,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const client = createClient();
    const user = await sessionUser(client);
    const { data, error: saveError } = user
      ? await client
          .from('payment_cards')
          .update({
            opening_balance: signed(value),
            opening_at: new Date().toISOString(),
          })
          .eq('user_id', user.id)
          .eq('account', account)
          .eq('kind', 'account')
          .select('account')
      : { data: null, error: new Error('sem sessão') };
    if (saveError || !data?.length) {
      setError('Não foi possível salvar o saldo. Tente de novo.');
      setBusy(false);
      return;
    }
    await onSaved?.();
    void refreshWidgetsOnce();
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="p-5 sm:max-w-md">
        <form onSubmit={save}>
          <DialogHeader>
            <DialogTitle>Ajustar saldo</DialogTitle>
            <DialogDescription>
              Digite o saldo que o app mostra agora para{' '}
              <CardName account={account} />. O extrato não muda.
            </DialogDescription>
          </DialogHeader>
          <div className="my-5">
            <BalanceFields
              id="adjust-balance"
              label="Saldo de agora"
              value={value}
              onChange={setValue}
            />
          </div>
          {error && (
            <p role="alert" className="mb-4 text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" variant="glass" disabled={busy}>
              {busy ? 'Salvando…' : 'Salvar saldo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Editar ou remover uma conta ou um cartão já cadastrado. */
export function EditBankDialog({
  card,
  cards,
  cycle,
  onClose,
  onSaved,
}: {
  card: PaymentCard;
  /** Todos os cadastrados, para o apelido não repetir nome. */
  cards: PaymentCard[];
  cycle?: CardCycle;
  onClose: () => void;
  onSaved?: () => void | Promise<unknown>;
}) {
  const credit = isCreditCard(card);
  const noun = credit ? 'cartão' : card.benefit ? 'benefício' : 'conta';
  const [benefit, setBenefit] = useState(card.benefit ?? null);
  const [bank, setBank] = useState<BankId>(card.bank_id);
  const [picking, setPicking] = useState(false);
  const [name, setName] = useState(card.account);
  const [nickname, setNicknameDraft] = useState(card.nickname ?? '');
  const [draft, setDraft] = useState<CardDraft>({
    closing: cycle ? String(cycle.closing_day) : '',
    due: cycle ? String(cycle.due_day) : '',
    limit: moneyField(card.credit_limit),
  });
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function finish() {
    await onSaved?.();
    void refreshWidgetsOnce();
    onClose();
  }

  async function save(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const next = name.trim();
    if (!next)
      return setError(credit ? 'Dê um nome ao cartão.' : 'Dê um nome à conta.');
    const closing = dayOf(draft.closing);
    const due = dayOf(draft.due);
    if (credit && (!closing || !due))
      return setError('Informe o vencimento e o fechamento, de 1 a 31.');
    const nicknameProblem =
      nicknameError(nickname, card.account, cards) ??
      (next !== card.account ? nicknameError(next, card.account, cards) : null);
    if (nicknameProblem) return setError(nicknameProblem);
    const savedNickname = nickname.trim() || null;
    setBusy(true);
    setError('');
    const client = createClient();
    // Primeiro os dados, depois o nome: se o nome já existir, nada se perde.
    const saved = credit
      ? await client.rpc('save_card', {
          p_account: card.account,
          p_bank: bank,
          p_closing: closing,
          p_due: due,
          p_limit: moneyOf(draft.limit)?.toNumber() ?? null,
        })
      : await client
          .from('payment_cards')
          .update({ bank_id: bank, ...(benefit && { benefit }) })
          .eq('user_id', card.user_id)
          .eq('account', card.account);
    const named = saved.error
      ? null
      : await client
          .from('payment_cards')
          .update({ nickname: savedNickname })
          .eq('user_id', card.user_id)
          .eq('account', card.account);
    if (named && !named.error) setNickname(card.account, savedNickname);
    const renamed =
      !saved.error && !named?.error && next !== card.account
        ? await client.rpc('rename_account', {
            p_old: card.account,
            p_new: next,
          })
        : null;
    const problem = saved.error ?? named?.error ?? renamed?.error ?? null;
    if (problem) {
      setError(failure(problem, 'Não foi possível salvar. Tente de novo.'));
      setBusy(false);
      return;
    }
    if (renamed) {
      setNickname(card.account, null);
      setNickname(next, savedNickname);
    }
    await finish();
  }

  async function remove() {
    setBusy(true);
    const { error: removeError } = await createClient().rpc('remove_account', {
      p_account: card.account,
    });
    setRemoving(false);
    if (removeError) {
      setError('Não foi possível remover. Tente de novo.');
      setBusy(false);
      return;
    }
    setNickname(card.account, null);
    await finish();
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
        <DialogContent className="p-5 sm:max-w-md">
          {picking ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  {benefit ? 'Qual é o benefício?' : 'Qual é o banco?'}
                </DialogTitle>
                <DialogDescription>
                  Muda só o logo e a cor; o nome continua {card.account}.
                </DialogDescription>
              </DialogHeader>
              <BrandPicker
                kind={benefit ? 'benefit' : 'bank'}
                onPick={(next) => {
                  setBank(next);
                  setPicking(false);
                }}
              />
            </>
          ) : (
            <form onSubmit={save} className="min-w-0">
              <DialogHeader>
                <DialogTitle>Editar {noun}</DialogTitle>
                <DialogDescription>
                  O nome novo vale também para o que já foi lançado.
                </DialogDescription>
              </DialogHeader>
              <div className="my-5 grid gap-4 text-sm">
                <div className="flex items-center gap-3 rounded-2xl border p-3">
                  <PaymentCardIcon bankId={bank} />
                  <span className="min-w-0 flex-1 truncate">
                    {bankName(bank)}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="glass-quiet"
                    onClick={() => setPicking(true)}
                  >
                    Trocar
                  </Button>
                </div>
                <div className="grid gap-2">
                  <label htmlFor="edit-bank-name">
                    {credit
                      ? 'Nome do cartão'
                      : benefit
                        ? 'Nome do benefício'
                        : 'Nome da conta'}
                  </label>
                  <Input
                    id="edit-bank-name"
                    maxLength={80}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    className="h-11"
                  />
                </div>
                <div className="grid gap-2">
                  <label htmlFor="edit-bank-nickname">Apelido (opcional)</label>
                  <Input
                    id="edit-bank-nickname"
                    maxLength={NICKNAME_MAX}
                    autoComplete="off"
                    value={nickname}
                    onChange={(event) => setNicknameDraft(event.target.value)}
                    placeholder="Ex.: Do dia a dia"
                    aria-describedby="edit-bank-nickname-help"
                  />
                  <p
                    id="edit-bank-nickname-help"
                    className="text-xs text-muted-foreground"
                  >
                    Aparece no lugar do nome em todo o app. Deixe vazio para
                    voltar ao nome original.
                  </p>
                </div>
                {benefit && (
                  <div className="grid gap-2">
                    <label htmlFor="edit-benefit">Tipo do benefício</label>
                    <Select
                      items={BENEFIT_TYPES.map((type) => ({
                        value: type.id,
                        label: type.name,
                      }))}
                      value={benefit}
                      onValueChange={(next) => next && setBenefit(next)}
                    >
                      <SelectTrigger id="edit-benefit" className="h-11 w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BENEFIT_TYPES.map((type) => (
                          <SelectItem key={type.id} value={type.id}>
                            {type.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {credit && (
                  <CardFields bank={bank} value={draft} onChange={setDraft} />
                )}
              </div>
              {error && (
                <p role="alert" className="mb-4 text-sm text-destructive">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="glass-destructive"
                  disabled={busy}
                  onClick={() => setRemoving(true)}
                >
                  Remover
                </Button>
                <Button type="submit" variant="glass" disabled={busy}>
                  {busy ? 'Salvando…' : 'Salvar'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={removing}
        onOpenChange={(open) => !open && !busy && setRemoving(false)}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remover <CardName account={card.account} />?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {credit
                ? 'O cartão sai das Faturas. As compras já lançadas continuam em Gastos.'
                : benefit
                  ? 'O saldo sai de Benefícios. O que já foi lançado continua em Gastos.'
                  : 'O saldo sai da tela inicial. O que já foi lançado continua em Gastos.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="glass-destructive"
              disabled={busy}
              onClick={() => void remove()}
            >
              {busy ? 'Removendo…' : 'Remover'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
