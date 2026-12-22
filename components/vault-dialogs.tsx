'use client';

import Decimal from 'decimal.js';
import { ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import { AccountSelect } from '@/components/account-select';
import { BrandPicker } from '@/components/brand-picker';
import { DateInput } from '@/components/date-input';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { bankName, type BankId } from '@/lib/banks';
import { bankIdOf, iofRuleText, type PiggyBank } from '@/lib/domain';
import { localMinute, momentOf } from '@/lib/entry-moment';
import { saoDate } from '@/lib/expense-insights';
import { refreshWidgetsOnce } from '@/lib/manual-refresh';
import { money } from '@/lib/money';
import { maskMoney, moneyOf } from '@/lib/money-input';
import type { PaymentCard } from '@/lib/payment-cards';
import { createClient } from '@/lib/supabase/client';
import { sessionUser } from '@/lib/supabase/session-user';

/* Cofrinhos à mão: criar, editar, guardar, retirar e acertar o saldo pelo que
   o banco mostra. Entre um acerto e outro, o rendimento é estimado pelo CDI. */

/** O dinheiro não veio nem foi para uma conta cadastrada. */
const OUTSIDE = 'Nenhuma conta do Vetra';

const percent = (text: string) => {
  const value = Number(text.replace(',', '.'));
  return Number.isFinite(value) && value > 0 && value <= 1000 ? value : null;
};
const percentText = (text: string) =>
  text
    .replace(/[^\d.,]/g, '')
    .replace('.', ',')
    .slice(0, 7);

function Toggle({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="grid gap-0.5">
        {label}
        <span className="text-xs text-muted-foreground">{hint}</span>
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export function VaultFormDialog({
  vault,
  onClose,
  onSaved,
  onDeleted,
}: {
  /** Sem ele, é um cofrinho novo. */
  vault?: PiggyBank;
  onClose: () => void;
  onSaved: () => void | Promise<unknown>;
  onDeleted?: () => void | Promise<unknown>;
}) {
  const [bank, setBank] = useState<BankId | null>(
    vault ? bankIdOf(vault.bank) : null,
  );
  const [otherName, setOtherName] = useState(
    vault && bankIdOf(vault.bank) === 'other' ? vault.bank : '',
  );
  const [name, setName] = useState(vault?.name ?? '');
  const [cdi, setCdi] = useState(
    vault ? String(Number(vault.cdi_percentage)).replace('.', ',') : '100',
  );
  const [iofExempt, setIofExempt] = useState(vault?.iof_exempt ?? false);
  const [taxExempt, setTaxExempt] = useState(vault?.tax_rule === 'Isento');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);

  async function save(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !bank) return;
    const rate = percent(cdi);
    const institution = bank === 'other' ? otherName.trim() : bankName(bank);
    if (!institution) return setError('Informe o nome do banco.');
    if (!name.trim()) return setError('Dê um nome ao cofrinho.');
    if (rate === null)
      return setError('Informe quanto rende, em % do CDI. Ex.: 100.');
    setBusy(true);
    setError('');
    const client = createClient();
    const values = {
      bank: institution,
      name: name.trim(),
      cdi_percentage: rate,
      excess_rate: rate,
      tax_rule: taxExempt ? 'Isento' : 'Regressivo',
      iof_exempt: iofExempt,
      iof_rule: iofRuleText(iofExempt),
    };
    try {
      if (vault) {
        const { error: failure } = await client
          .from('piggy_banks')
          .update(values)
          .eq('id', vault.id);
        if (failure) throw failure;
      } else {
        const user = await sessionUser(client);
        if (!user) throw new Error('sem sessão');
        const { data, error: failure } = await client
          .from('piggy_banks')
          .insert({
            ...values,
            user_id: user.id,
            product: 'Cofrinho',
            policy_version: 'manual',
          })
          .select('id')
          .single();
        if (failure) throw failure;
        const opening = moneyOf(amount);
        if (opening?.gt(0)) {
          const { error: depositFailure } = await client
            .from('transactions')
            .insert({
              user_id: user.id,
              piggy_bank_id: data.id,
              kind: 'deposit',
              amount: opening.toFixed(2),
              occurred_at: new Date().toISOString(),
              note: 'Saldo ao cadastrar',
            });
          if (depositFailure) {
            // Sem o saldo, o cofrinho ficaria zerado sem aviso: desfaz.
            await client.from('piggy_banks').delete().eq('id', data.id);
            throw depositFailure;
          }
        }
      }
      await onSaved();
      onClose();
    } catch {
      setError('Não foi possível salvar. Tente de novo.');
      setBusy(false);
    }
  }

  async function remove() {
    if (!vault || busy) return;
    setBusy(true);
    const { error: failure } = await createClient()
      .from('piggy_banks')
      .delete()
      .eq('id', vault.id);
    if (failure) {
      setBusy(false);
      setDeleting(false);
      setError('Não foi possível excluir. Tente de novo.');
      return;
    }
    void refreshWidgetsOnce();
    await onDeleted?.();
    onClose();
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {vault ? 'Editar cofrinho' : 'Novo cofrinho'}
            </DialogTitle>
            <DialogDescription>
              {bank
                ? 'O rendimento é estimado pelo CDI. Dá para acertar o saldo quando quiser.'
                : 'Em qual banco o dinheiro está guardado?'}
            </DialogDescription>
          </DialogHeader>
          {!bank ? (
            <BrandPicker
              onPick={(next) => {
                setBank(next);
                if (!name && next !== 'other')
                  setName(`Cofrinho ${bankName(next)}`);
              }}
            />
          ) : (
            <form onSubmit={save} className="grid gap-4 text-sm">
              <div className="flex items-center gap-3">
                <PaymentCardIcon bankId={bank} />
                <span className="min-w-0 flex-1 truncate font-medium">
                  {bank === 'other' ? 'Outro banco' : bankName(bank)}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="glass-quiet"
                  onClick={() => setBank(null)}
                >
                  <ChevronLeft />
                  Trocar
                </Button>
              </div>
              {bank === 'other' && (
                <div className="grid gap-2">
                  <label htmlFor="vault-bank">Nome do banco</label>
                  <Input
                    id="vault-bank"
                    maxLength={40}
                    className="h-11"
                    value={otherName}
                    onChange={(event) => setOtherName(event.target.value)}
                  />
                </div>
              )}
              <div className="grid gap-2">
                <label htmlFor="vault-name">Nome do cofrinho</label>
                <Input
                  id="vault-name"
                  maxLength={80}
                  className="h-11"
                  placeholder="Ex.: Reserva"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              {!vault && (
                <div className="grid gap-2">
                  <label htmlFor="vault-amount">Quanto tem hoje</label>
                  <Input
                    id="vault-amount"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="R$ 0,00"
                    className="h-11 tabular-nums"
                    value={amount}
                    onChange={(event) =>
                      setAmount(maskMoney(event.target.value))
                    }
                  />
                </div>
              )}
              <div className="grid gap-2">
                <label htmlFor="vault-cdi">Quanto rende (% do CDI)</label>
                <Input
                  id="vault-cdi"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="100"
                  className="h-11 tabular-nums"
                  value={cdi}
                  onChange={(event) => setCdi(percentText(event.target.value))}
                />
              </div>
              <Toggle
                id="vault-iof"
                label="Sem IOF"
                hint="O banco não cobra nem nos primeiros 30 dias."
                checked={iofExempt}
                onChange={setIofExempt}
              />
              <Toggle
                id="vault-tax"
                label="Sem imposto de renda"
                hint="LCI, LCA e poupança, por exemplo."
                checked={taxExempt}
                onChange={setTaxExempt}
              />
              {error && (
                <p role="alert" className="text-destructive">
                  {error}
                </p>
              )}
              <DialogFooter>
                {vault && (
                  <Button
                    type="button"
                    variant="glass-destructive"
                    disabled={busy}
                    onClick={() => setDeleting(true)}
                  >
                    Excluir
                  </Button>
                )}
                <Button type="submit" variant="glass" disabled={busy}>
                  {busy ? 'Salvando…' : 'Salvar'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={deleting}
        onOpenChange={(open) => !busy && setDeleting(open)}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {vault?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Some com todos os aportes, retiradas e rendimentos dele, e o que
              saiu das suas contas volta ao saldo delas. Se ele só acabou,
              prefira Arquivar. Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="glass-destructive"
              disabled={busy}
              onClick={() => void remove()}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Guardar ou retirar dinheiro de um cofrinho. */
export function VaultMoveDialog({
  vault,
  kind,
  available,
  accounts,
  onClose,
  onSaved,
}: {
  vault: PiggyBank;
  kind: 'deposit' | 'withdrawal';
  /** Saldo líquido de agora. */
  available: Decimal;
  accounts: PaymentCard[];
  onClose: () => void;
  onSaved: () => void | Promise<unknown>;
}) {
  const saving = kind === 'deposit';
  const today = saoDate(new Date());
  const [amount, setAmount] = useState('');
  const [account, setAccount] = useState(accounts[0]?.account ?? OUTSIDE);
  const [day, setDay] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const value = moneyOf(amount) ?? new Decimal(0);
  const tooMuch = !saving && day === today && value.gt(available);

  async function save(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || value.lte(0) || tooMuch || !day) return;
    setBusy(true);
    setError('');
    const client = createClient();
    const user = await sessionUser(client);
    const { error: failure } = user
      ? await client.from('transactions').insert({
          user_id: user.id,
          piggy_bank_id: vault.id,
          kind,
          amount: value.toFixed(2),
          occurred_at:
            day === today
              ? momentOf(localMinute(), false)
              : momentOf(`${day}T12:00`, true),
          account: account === OUTSIDE ? null : account,
        })
      : { error: new Error('sem sessão') };
    if (failure) {
      setError('Não foi possível salvar. Tente de novo.');
      setBusy(false);
      return;
    }
    void refreshWidgetsOnce();
    await onSaved();
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={save}>
          <DialogHeader>
            <DialogTitle>{saving ? 'Guardar' : 'Retirar'}</DialogTitle>
            <DialogDescription>
              {vault.name}. O Vetra só anota: o dinheiro é movido no app do
              banco.
            </DialogDescription>
          </DialogHeader>
          <div className="my-5 grid gap-4 text-sm">
            <div className="grid gap-2">
              <label htmlFor="vault-move-amount">Valor</label>
              <Input
                id="vault-move-amount"
                inputMode="numeric"
                autoComplete="off"
                placeholder="R$ 0,00"
                className="h-11 text-lg font-semibold tabular-nums"
                value={amount}
                onChange={(event) => setAmount(maskMoney(event.target.value))}
              />
              {!saving && (
                <div className="flex items-center justify-between gap-3">
                  <p
                    className={
                      tooMuch
                        ? 'text-xs text-destructive'
                        : 'text-xs text-muted-foreground'
                    }
                  >
                    {tooMuch ? 'Passa do que tem: ' : 'Tem '}
                    {money(available)}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="glass-quiet"
                    onClick={() => setAmount(money(available))}
                  >
                    Tudo
                  </Button>
                </div>
              )}
            </div>
            <div className="grid gap-2">
              <label htmlFor="vault-move-account">
                {saving ? 'Saiu de' : 'Foi para'}
              </label>
              <AccountSelect
                id="vault-move-account"
                value={account}
                options={[
                  ...accounts.map((item) => ({
                    account: item.account,
                    bankId: item.bank_id,
                  })),
                  { account: OUTSIDE, bankId: 'other' as const },
                ]}
                onChange={setAccount}
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="vault-move-day">Dia</label>
              <DateInput
                id="vault-move-day"
                value={day}
                max={today}
                onValueChange={setDay}
              />
            </div>
          </div>
          {error && (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="submit"
              variant="glass"
              disabled={busy || tooMuch || !day || value.lte(0)}
            >
              {busy ? 'Salvando…' : saving ? 'Guardar' : 'Retirar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Acertar o saldo pelo que o app do banco mostra agora. */
export function VaultBalanceDialog({
  vault,
  net,
  taxes,
  onClose,
  onSaved,
}: {
  vault: PiggyBank;
  net: Decimal;
  /** Impostos estimados hoje: separam o bruto do líquido informado. */
  taxes: Decimal;
  onClose: () => void;
  onSaved: () => void | Promise<unknown>;
}) {
  const [amount, setAmount] = useState(money(net));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const value = moneyOf(amount) ?? new Decimal(0);
    setBusy(true);
    setError('');
    const client = createClient();
    const user = await sessionUser(client);
    const { error: failure } = user
      ? await client.from('balance_snapshots').upsert(
          {
            user_id: user.id,
            piggy_bank_id: vault.id,
            snapshot_date: saoDate(new Date()),
            net_balance: value.toFixed(2),
            gross_balance: value
              .plus(value.gt(0) ? Decimal.max(taxes, 0) : 0)
              .toFixed(2),
            source: 'manual',
            created_at: new Date().toISOString(),
          },
          { onConflict: 'piggy_bank_id,snapshot_date' },
        )
      : { error: new Error('sem sessão') };
    if (failure) {
      setError('Não foi possível salvar. Tente de novo.');
      setBusy(false);
      return;
    }
    await onSaved();
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={save}>
          <DialogHeader>
            <DialogTitle>Atualizar saldo</DialogTitle>
            <DialogDescription>
              Copie o valor que o app do banco mostra agora para {vault.name}. A
              diferença entra como rendimento.
            </DialogDescription>
          </DialogHeader>
          <div className="my-5 grid gap-2 text-sm">
            <label htmlFor="vault-balance">Saldo líquido</label>
            <Input
              id="vault-balance"
              inputMode="numeric"
              autoComplete="off"
              className="h-11 text-lg font-semibold tabular-nums"
              value={amount}
              onChange={(event) => setAmount(maskMoney(event.target.value))}
            />
            <p className="text-xs text-muted-foreground">
              Guardou ou retirou dinheiro? Registre primeiro em Guardar ou
              Retirar.
            </p>
          </div>
          {error && (
            <p role="alert" className="mb-3 text-sm text-destructive">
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
