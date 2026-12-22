'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';

/** Mudar o nome da saudação. `onSaved` só roda se o Supabase gravou. */
export function AccountNameDialog({
  name,
  onClose,
  onSaved,
}: {
  name: string;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const next = value.trim().replace(/\s+/g, ' ');

  async function save(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !next) return;
    setBusy(true);
    setError('');
    const { error: failure } = await createClient().auth.updateUser({
      data: { full_name: next },
    });
    if (failure) {
      setError('Não foi possível salvar o nome. Tente de novo.');
      setBusy(false);
      return;
    }
    onSaved(next);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Seu nome</DialogTitle>
          <DialogDescription>
            É como o Vetra chama você na tela inicial.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={save}>
          <Input
            aria-label="Nome"
            autoComplete="name"
            maxLength={60}
            required
            className="h-11"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            type="submit"
            className="h-11"
            disabled={busy || !next || next === name}
          >
            {busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
