'use client';

import { ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import { BrandPicker } from '@/components/brand-picker';
import { DateInput } from '@/components/date-input';
import { CardName } from '@/components/card-name';
import { PaymentCardIcon } from '@/components/payment-card-icon';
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
import { bankName, type BankId } from '@/lib/banks';
import {
  BENEFIT_TYPES,
  RECHARGE_CATEGORY,
  type BenefitType,
} from '@/lib/benefits';
import { saoDate } from '@/lib/expense-insights';
import { freeName } from '@/lib/manual-cards';
import { refreshWidgetsOnce } from '@/lib/manual-refresh';
import { maskMoney, moneyOf } from '@/lib/money-input';
import type { PaymentCard } from '@/lib/payment-cards';
import { createClient } from '@/lib/supabase/client';
import { sessionUser } from '@/lib/supabase/session-user';

type Saved = () => void | Promise<unknown>;

/** Novo benefício: a empresa e depois os saldos que ela tem. */
export function AddBenefitDialog({
  cards,
  initialBrand = null,
  onClose,
  onSaved,
}: {
  /** Tudo o que já existe: o nome é único entre contas e cartões. */
  cards: PaymentCard[];
  initialBrand?: BankId | null;
  onClose: () => void;
  onSaved?: Saved;
}) {
  const [brand, setBrand] = useState<BankId | null>(initialBrand);
  const [otherName, setOtherName] = useState('');
  /** Tipo marcado → saldo digitado. */
  const [chosen, setChosen] = useState<Partial<Record<BenefitType, string>>>(
    {},
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!brand || busy) return;
    const base = brand === 'other' ? otherName.trim() : bankName(brand);
    const types = BENEFIT_TYPES.filter((type) => type.id in chosen);
    if (!base) return setError('Dê um nome ao benefício.');
    if (!types.length) return setError('Marque pelo menos um saldo.');
    setBusy(true);
    setError('');
    const client = createClient();
    const user = await sessionUser(client);
    const now = new Date().toISOString();
    const { error: failure } = user
      ? await client.from('payment_cards').insert(
          types.map((type) => ({
            user_id: user.id,
            account: freeName(`${base} ${type.name}`, cards),
            bank_id: brand,
            kind: 'account',
            benefit: type.id,
            opening_balance: moneyOf(chosen[type.id] ?? '')?.toFixed(2) ?? '0',
            opening_at: now,
          })),
        )
      : { error: new Error('sem sessão') };
    if (failure) {
      setError('Não foi possível salvar o benefício. Tente de novo.');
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
        {!brand ? (
          <>
            <DialogHeader>
              <DialogTitle>Qual é o benefício?</DialogTitle>
              <DialogDescription>
                Vale-refeição, alimentação, transporte e outros.
              </DialogDescription>
            </DialogHeader>
            <BrandPicker
              kind="benefit"
              onPick={(next) => {
                setBrand(next);
                setError('');
              }}
            />
          </>
        ) : (
          <form onSubmit={save} className="min-w-0">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2.5">
                <PaymentCardIcon bankId={brand} size="row" />
                {brand === 'other' ? 'Outro benefício' : bankName(brand)}
              </DialogTitle>
              <DialogDescription>
                Marque os saldos que você tem e quanto há em cada um.
              </DialogDescription>
            </DialogHeader>
            {brand === 'other' && (
              <div className="mt-4 grid gap-2 text-sm">
                <label htmlFor="benefit-name">Nome da empresa</label>
                <Input
                  id="benefit-name"
                  maxLength={60}
                  value={otherName}
                  onChange={(event) => setOtherName(event.target.value)}
                  placeholder="Ex.: Vale da empresa"
                  className="h-11"
                />
              </div>
            )}
            <ul className="my-4">
              {BENEFIT_TYPES.map((type) => {
                const on = type.id in chosen;
                const id = `benefit-${type.id}`;
                return (
                  <li key={type.id} className="flex h-12 items-center gap-3">
                    <Checkbox
                      id={id}
                      checked={on}
                      onCheckedChange={(checked) =>
                        setChosen((current) => {
                          const next = { ...current };
                          if (checked) next[type.id] = '';
                          else delete next[type.id];
                          return next;
                        })
                      }
                    />
                    <label
                      htmlFor={id}
                      className="flex h-full min-w-0 flex-1 items-center text-[15px]"
                    >
                      {type.name}
                    </label>
                    {on && (
                      <Input
                        aria-label={`Saldo de ${type.name}`}
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="R$ 0,00"
                        value={chosen[type.id]}
                        onChange={(event) =>
                          setChosen((current) => ({
                            ...current,
                            [type.id]: maskMoney(event.target.value),
                          }))
                        }
                        className="h-10 w-36 text-right tabular-nums"
                      />
                    )}
                  </li>
                );
              })}
            </ul>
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
                onClick={() => setBrand(null)}
              >
                <ChevronLeft />
                Trocar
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

/** A recarga soma no saldo e aparece no extrato, sem contar como renda. */
export function RechargeDialog({
  account,
  onClose,
  onSaved,
}: {
  account: string;
  onClose: () => void;
  onSaved?: Saved;
}) {
  const [amount, setAmount] = useState('');
  const today = saoDate(new Date());
  const [day, setDay] = useState(today);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const value = moneyOf(amount);
    if (!value?.gt(0)) return setError('Informe quanto caiu.');
    if (!day || day > today) return setError('Informe o dia do depósito.');
    setBusy(true);
    setError('');
    const client = createClient();
    const user = await sessionUser(client);
    const { error: failure } = user
      ? await client.from('financial_entries').insert({
          user_id: user.id,
          entry_type: 'income',
          amount: value.toFixed(2),
          description: description.trim() || 'Recarga',
          category: RECHARGE_CATEGORY,
          account,
          occurred_at:
            day === today ? new Date().toISOString() : `${day}T12:00:00-03:00`,
          excluded_from_totals: true,
        })
      : { error: new Error('sem sessão') };
    if (failure) {
      setError('Não foi possível salvar o depósito. Tente de novo.');
      setBusy(false);
      return;
    }
    await onSaved?.();
    void refreshWidgetsOnce();
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="p-5 sm:max-w-sm">
        <form onSubmit={save}>
          <DialogHeader>
            <DialogTitle>Registrar depósito</DialogTitle>
            <DialogDescription>
              Soma no saldo de <CardName account={account} />, sem contar como
              renda. Se for de antes do saldo informado, entra só no histórico.
            </DialogDescription>
          </DialogHeader>
          <div className="my-5 grid gap-2 text-sm">
            <label htmlFor="recharge-amount">Quanto caiu</label>
            <Input
              id="recharge-amount"
              inputMode="numeric"
              autoComplete="off"
              placeholder="R$ 0,00"
              value={amount}
              onChange={(event) => setAmount(maskMoney(event.target.value))}
              className="h-11 tabular-nums"
            />
            <label htmlFor="recharge-day" className="mt-2">
              Dia do depósito
            </label>
            <DateInput
              id="recharge-day"
              value={day}
              onValueChange={setDay}
              max={today}
            />
            <label htmlFor="recharge-description" className="mt-2">
              Descrição (opcional)
            </label>
            <Input
              id="recharge-description"
              maxLength={160}
              placeholder="Recarga"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="h-11"
            />
          </div>
          {error && (
            <p role="alert" className="mb-4 text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" variant="glass" disabled={busy}>
              {busy ? 'Salvando…' : 'Adicionar ao saldo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
