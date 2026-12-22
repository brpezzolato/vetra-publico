'use client';

import { useState } from 'react';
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
import { Input } from '@/components/ui/input';

/** Confirmação de algo sem volta: só libera com o e-mail da conta digitado.
 * `onConfirm` devolve a mensagem de erro, ou vazio se deu certo. */
export function ConfirmEmailDialog({
  email,
  title,
  description,
  action,
  busyLabel,
  onConfirm,
  onClose,
}: {
  email: string;
  title: string;
  description: string;
  action: string;
  busyLabel: string;
  onConfirm: (typed: string) => Promise<string>;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const matches =
    email !== '' && typed.trim().toLowerCase() === email.toLowerCase();

  async function confirm() {
    if (busy || !matches) return;
    setBusy(true);
    setError('');
    const failure = await onConfirm(typed.trim());
    if (failure) {
      setError(failure);
      setBusy(false);
    }
  }

  return (
    <AlertDialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {description} Para confirmar, digite o e-mail da conta: {email}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Input
          type="email"
          aria-label="E-mail da conta"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="h-11"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            variant="glass-destructive"
            disabled={busy || !matches}
            onClick={(event) => {
              event.preventDefault();
              void confirm();
            }}
          >
            {busy ? busyLabel : action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
