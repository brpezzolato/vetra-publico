'use client';

import Decimal from 'decimal.js';
import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AccountSelect } from '@/components/account-select';
import { DateInput } from '@/components/date-input';
import { Private } from '@/components/private-value';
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
import type { CardInvoice } from '@/lib/card-invoices';
import { localMinute, momentOf } from '@/lib/entry-moment';
import { saoDate } from '@/lib/expense-insights';
import { refreshWidgetsOnce } from '@/lib/manual-refresh';
import { money } from '@/lib/money';
import { maskMoney, moneyOf } from '@/lib/money-input';
import type { PaymentCard } from '@/lib/payment-cards';
import { createClient } from '@/lib/supabase/client';
import { sessionUser } from '@/lib/supabase/session-user';

const ddmm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
/** Pagamento sem conta: saiu de um lugar que não está no Vetra. */
const NONE = 'Outra conta';

/**
 * Pagamentos de uma fatura: a pessoa registra quanto pagou, quando e de qual
 * conta saiu. O valor sai do saldo da conta e devolve o limite do cartão.
 */
export function InvoicePayment({
  invoice,
  accounts,
  onChanged,
}: {
  invoice: CardInvoice;
  /** Contas de onde o pagamento pode sair. */
  accounts: PaymentCard[];
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [amount, setAmount] = useState('');
  const [from, setFrom] = useState('');
  const [day, setDay] = useState(() => saoDate(new Date()));
  const balance = new Decimal(invoice.balance);
  const today = saoDate(new Date());
  const value = moneyOf(amount) ?? new Decimal(0);
  const tooMuch = value.gt(balance);
  const after = Decimal.max(balance.minus(value), 0);

  function start() {
    setAmount(money(balance));
    setFrom(
      accounts.find((account) => account.account === from)?.account ??
        accounts[0]?.account ??
        NONE,
    );
    setDay(today);
    setError('');
    setOpen(true);
  }

  async function save(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || value.lte(0) || tooMuch || !day) return;
    setBusy(true);
    setError('');
    const client = createClient();
    const user = await sessionUser(client);
    const { error: failure } = user
      ? await client.from('card_invoice_payments').insert({
          user_id: user.id,
          account: invoice.account,
          invoice_due: invoice.due,
          amount: value.toFixed(2),
          paid_at:
            day === today
              ? momentOf(localMinute(), false)
              : momentOf(`${day}T12:00`, true),
          paid_from: from === NONE ? null : from,
        })
      : { error: new Error('sem sessão') };
    setBusy(false);
    if (failure) {
      setError('Não foi possível registrar. Tente de novo.');
      return;
    }
    setOpen(false);
    void refreshWidgetsOnce();
    onChanged();
  }

  async function remove(id: string) {
    setBusy(true);
    setError('');
    const { error: failure } = await createClient()
      .from('card_invoice_payments')
      .delete()
      .eq('id', id);
    setBusy(false);
    if (failure) {
      setError('Não foi possível apagar. Tente de novo.');
      return;
    }
    void refreshWidgetsOnce();
    onChanged();
  }

  const payments = [...invoice.payments].sort((a, b) =>
    a.paid_at.localeCompare(b.paid_at),
  );
  if (balance.lte(0) && !payments.length) return null;

  return (
    <section className="mb-6 rounded-3xl border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm text-muted-foreground">
          {balance.gt(0) ? (
            <>
              Falta pagar{' '}
              <span className="font-medium text-foreground tabular-nums">
                <Private>{money(balance)}</Private>
              </span>
            </>
          ) : (
            'Nada falta nesta fatura'
          )}
        </p>
        {balance.gt(0) && (
          <Button
            variant="glass"
            size="sm"
            disabled={busy}
            onClick={start}
            className="shrink-0"
          >
            <Check />
            Paguei
          </Button>
        )}
      </div>

      {payments.length > 0 && (
        <ul className="mt-3 divide-y border-t">
          {payments.map((payment) => (
            <li key={payment.id} className="flex items-center gap-3 py-2.5">
              <Check
                aria-hidden="true"
                className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">Pagamento</p>
                <p className="truncate text-xs text-muted-foreground">
                  {ddmm(saoDate(new Date(payment.paid_at)))}
                  {payment.paid_from && ` · saiu de ${payment.paid_from}`}
                </p>
              </div>
              <p className="text-sm font-semibold tabular-nums">
                <Private>{money(Number(payment.amount))}</Private>
              </p>
              <Button
                variant="ghost"
                size="icon"
                disabled={busy}
                onClick={() => void remove(payment.id)}
                aria-label={`Apagar pagamento de ${money(Number(payment.amount))}`}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {error && !open && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={save}>
            <DialogHeader>
              <DialogTitle>Registrar pagamento</DialogTitle>
              <DialogDescription>
                Fatura que vence em {ddmm(invoice.due)}. O Vetra só anota: o
                pagamento é feito no app do banco.
              </DialogDescription>
            </DialogHeader>
            <div className="my-5 grid gap-4 text-sm">
              <div className="grid gap-2">
                <label htmlFor="payment-amount">Quanto você pagou</label>
                <Input
                  id="payment-amount"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="R$ 0,00"
                  value={amount}
                  onChange={(event) => setAmount(maskMoney(event.target.value))}
                  className="h-11 tabular-nums"
                />
                <p
                  className={
                    tooMuch
                      ? 'text-xs text-destructive'
                      : 'text-xs text-muted-foreground'
                  }
                >
                  {tooMuch
                    ? `Passa do que falta na fatura (${money(balance)}).`
                    : after.gt(0)
                      ? `Ainda ficam ${money(after)} em aberto.`
                      : 'Quita a fatura.'}
                </p>
              </div>
              <div className="grid gap-2">
                <label htmlFor="payment-from">Saiu de</label>
                <AccountSelect
                  id="payment-from"
                  value={from}
                  options={[
                    ...accounts.map((account) => ({
                      account: account.account,
                      bankId: account.bank_id,
                    })),
                    { account: NONE, bankId: 'other' as const },
                  ]}
                  onChange={setFrom}
                />
              </div>
              <div className="grid gap-2">
                <label htmlFor="payment-day">Dia</label>
                <DateInput
                  id="payment-day"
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
                {busy ? 'Salvando…' : 'Registrar pagamento'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
