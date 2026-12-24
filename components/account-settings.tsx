'use client';

import { Eraser, KeyRound, LogOut, Trash2, UserRound } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AccountNameDialog } from '@/components/account-name-dialog';
import { ConfirmEmailDialog } from '@/components/confirm-email-dialog';
import { GroupedRow, GroupedSection, RowIcon } from '@/components/grouped-list';
import { writeNicknames } from '@/lib/card-nicknames';
import { writeCategories } from '@/lib/custom-categories';
import { cn } from '@/lib/utils';
import { createClient } from '@/lib/supabase/client';

/** O que o aparelho guarda do que a pessoa digitou. */
function forgetLocalData() {
  try {
    localStorage.removeItem('vetra:dashboard-cache');
    localStorage.removeItem('vetra:monthly-budget');
    sessionStorage.removeItem('vetra:bank-menu-cache');
  } catch {}
  writeNicknames({});
  writeCategories([]);
}

/** Configurações → Sua conta: nome, senha, sair, limpar os dados e excluir. */
export function AccountSettings() {
  const client = useMemo(() => createClient(), []);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [open, setOpen] = useState<'name' | 'clear' | 'remove' | null>(null);
  const [cleared, setCleared] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    void client.auth.getSession().then(({ data }) => {
      if (!alive) return;
      const user = data.session?.user;
      const saved: unknown =
        user?.user_metadata?.full_name ?? user?.user_metadata?.name;
      setEmail(user?.email ?? '');
      setName(typeof saved === 'string' ? saved.trim() : '');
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

  async function clear() {
    const { error: failure } = await client.rpc('clear_my_data');
    if (failure)
      return /desbloqueie/i.test(failure.message)
        ? 'Desbloqueie o Vetra e tente de novo. Nada foi apagado.'
        : 'Não foi possível limpar os dados. Confira a internet e tente de novo.';
    forgetLocalData();
    setOpen(null);
    setCleared(true);
    return '';
  }

  async function remove(typed: string) {
    try {
      const response = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: typed }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        return body.error ?? 'Não foi possível excluir a conta.';
      }
    } catch {
      return 'Sem conexão. Confira a internet e tente de novo.';
    }
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {}
    window.location.replace('/auth');
    return '';
  }

  const action = (label: string, run: () => void, className?: string) => (
    <button
      type="button"
      onClick={() => {
        setError('');
        run();
      }}
      className={cn(
        "block w-full text-left after:absolute after:inset-0 after:content-['']",
        className,
      )}
    >
      {label}
    </button>
  );

  return (
    <div>
      {error && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {error}
        </p>
      )}
      {cleared && (
        <output className="mb-4 block text-sm text-muted-foreground">
          Os seus dados foram apagados. A conta continua ativa.
        </output>
      )}
      <GroupedSection title="Perfil">
        <GroupedRow
          icon={<RowIcon icon={UserRound} />}
          title={action('Nome', () => setOpen('name'))}
          subtitle={name || 'Como você quer ser chamado'}
        />
        <GroupedRow
          icon={<RowIcon icon={KeyRound} />}
          title={action('Trocar a senha', () =>
            window.location.assign('/auth/nova-senha'),
          )}
          subtitle="Com um código enviado por e-mail"
        />
      </GroupedSection>
      <GroupedSection title="Você entrou como">
        <GroupedRow
          icon={<RowIcon icon={LogOut} />}
          title={action('Sair', () => void signOut())}
          subtitle={email || undefined}
        />
      </GroupedSection>
      <GroupedSection
        title="Limpar dados"
        footer="Apaga tudo o que você lançou e as suas preferências, para começar do zero. O seu nome, o login e o bloqueio continuam."
      >
        <GroupedRow
          icon={<RowIcon icon={Eraser} />}
          title={action(
            'Limpar meus dados',
            () => {
              setCleared(false);
              setOpen('clear');
            },
            'text-destructive',
          )}
        />
      </GroupedSection>
      <GroupedSection
        title="Excluir conta"
        footer="Apaga na hora o seu cadastro e tudo o que você lançou. Não dá para recuperar depois."
      >
        <GroupedRow
          icon={<RowIcon icon={Trash2} />}
          title={action(
            'Excluir minha conta',
            () => setOpen('remove'),
            'text-destructive',
          )}
        />
      </GroupedSection>
      {open === 'name' && (
        <AccountNameDialog
          name={name}
          onClose={() => setOpen(null)}
          onSaved={(saved) => {
            setName(saved);
            setOpen(null);
          }}
        />
      )}
      {open === 'clear' && (
        <ConfirmEmailDialog
          email={email}
          title="Limpar os seus dados?"
          description="Bancos, gastos, faturas, assinaturas, benefícios, cofrinhos e preferências são apagados para sempre. A conta continua."
          action="Limpar tudo"
          busyLabel="Limpando…"
          onConfirm={clear}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'remove' && (
        <ConfirmEmailDialog
          email={email}
          title="Excluir a sua conta?"
          description="O cadastro, bancos, gastos, faturas, assinaturas e cofrinhos são apagados para sempre."
          action="Excluir para sempre"
          busyLabel="Excluindo…"
          onConfirm={remove}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
