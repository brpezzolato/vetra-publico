'use client';

import { useState } from 'react';
import { DateInput } from '@/components/date-input';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DEPOSIT_PREF,
  shiftDays,
  type BenefitBalance,
  type DepositChoices,
} from '@/lib/benefit-cycle';
import { saoDate } from '@/lib/expense-insights';
import { createClient } from '@/lib/supabase/client';
import { sessionUser } from '@/lib/supabase/session-user';

const dayLabel = (day: string) => day.split('-').reverse().join('/');

/** A data do próximo depósito da empresa: a do app ou uma escolhida à mão. */
export function NextDepositDialog({
  benefit,
  onClose,
  onSaved,
}: {
  /** Qualquer saldo da empresa: a data é a mesma para todos. */
  benefit: BenefitBalance;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const tomorrow = shiftDays(saoDate(new Date()), 1);
  const suggested = benefit.suggestedDeposit;
  const [day, setDay] = useState(benefit.nextDeposit ?? tomorrow);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(next: string | null) {
    if (busy) return;
    setBusy(true);
    setError('');
    const client = createClient();
    const user = await sessionUser(client);
    // Relê antes de gravar: a preferência guarda as datas de todas as empresas.
    const { data, error: readError } = await client
      .from('user_preferences')
      .select('value')
      .eq('key', DEPOSIT_PREF)
      .maybeSingle();
    const choices = { ...(data?.value as DepositChoices | undefined) };
    if (next)
      choices[benefit.group] = { day: next, after: benefit.lastDeposit };
    else delete choices[benefit.group];
    const { error: failure } =
      !user || readError
        ? { error: readError ?? new Error('sem sessão') }
        : await client.from('user_preferences').upsert(
            {
              user_id: user.id,
              key: DEPOSIT_PREF,
              value: choices,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,key' },
          );
    if (failure) {
      setError('Não foi possível salvar a data. Tente de novo.');
      setBusy(false);
      return;
    }
    await onSaved();
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="p-5 sm:max-w-sm">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (day >= tomorrow) void save(day);
          }}
        >
          <DialogHeader>
            <DialogTitle>Próximo depósito</DialogTitle>
            <DialogDescription>
              {suggested
                ? `Pelo histórico, o app espera o depósito em ${dayLabel(suggested)}. `
                : ''}
              O valor do dia e a previsão contam até a data escolhida. Quando o
              depósito chegar, o app volta a sugerir sozinho.
            </DialogDescription>
          </DialogHeader>
          <div className="my-5 grid gap-2 text-sm">
            <label htmlFor="next-deposit">Data do depósito</label>
            <DateInput
              id="next-deposit"
              value={day}
              onValueChange={setDay}
              min={tomorrow}
            />
          </div>
          {error && (
            <p role="alert" className="mb-4 text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            {benefit.chosen && (
              <Button
                type="button"
                variant="glass-quiet"
                disabled={busy}
                onClick={() => void save(null)}
              >
                Usar a sugestão do app
              </Button>
            )}
            <Button
              type="submit"
              variant="glass"
              disabled={busy || day < tomorrow}
            >
              {busy ? 'Salvando…' : 'Salvar data'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
