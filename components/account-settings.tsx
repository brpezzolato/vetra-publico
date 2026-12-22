'use client';

import { LogOut, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { GroupedRow, GroupedSection, RowIcon } from '@/components/grouped-list';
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
import { createClient } from '@/lib/supabase/client';

/** Configurações → Sua conta: sair e excluir a conta com todos os dados. */
export function AccountSettings() {
  const client = useMemo(() => createClient(), []);
  const [email, setEmail] = useState('');
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    void client.auth.getSession().then(({ data }) => {
      if (alive) setEmail(data.session?.user.email ?? '');
    });
    return () => {
      alive = false;
    };
  }, [client]);

  async function signOut() {
    setError('');
    const { error: failure } = await client.auth.signOut();
    if (failure) return setError('Não foi possível sair. Tente de novo.');
    window.location.replace('/auth');
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: typed.trim() }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(body.error ?? 'Não foi possível excluir a conta.');
      }
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {}
      window.location.replace('/auth');
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível excluir a conta.',
      );
      setBusy(false);
    }
  }

  const matches =
    email !== '' && typed.trim().toLowerCase() === email.toLowerCase();

  return (
    <div>
      {error && !open && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {error}
        </p>
      )}
      <GroupedSection title="Você entrou como">
        <GroupedRow
          icon={<RowIcon icon={LogOut} />}
          title={
            <button
              type="button"
              onClick={() => void signOut()}
              className="block w-full text-left after:absolute after:inset-0 after:content-['']"
            >
              Sair
            </button>
          }
          subtitle={email || undefined}
        />
      </GroupedSection>
      <GroupedSection
        title="Excluir conta"
        footer="Apaga na hora o seu cadastro e tudo o que você lançou. Não dá para recuperar depois."
      >
        <GroupedRow
          icon={<RowIcon icon={Trash2} />}
          title={
            <button
              type="button"
              onClick={() => {
                setTyped('');
                setError('');
                setOpen(true);
              }}
              className="block w-full text-left text-destructive after:absolute after:inset-0 after:content-['']"
            >
              Excluir minha conta
            </button>
          }
        />
      </GroupedSection>
      <AlertDialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir a sua conta?</AlertDialogTitle>
            <AlertDialogDescription>
              Bancos, gastos, faturas, assinaturas e cofrinhos são apagados para
              sempre. Para confirmar, digite o e-mail da conta: {email}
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
                void remove();
              }}
            >
              {busy ? 'Excluindo…' : 'Excluir para sempre'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
