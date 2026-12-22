'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { EmailCodeForm } from '@/components/email-code-form';
import { VetraMark } from '@/components/vetra-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';

/* Senha nova, por código: um link abriria o Safari em vez do app instalado no
   iPhone, e a sessão não voltaria para cá. */

const FIELD = 'h-12 rounded-2xl px-4 text-base';

export default function NewPasswordPage() {
  const client = useMemo(() => createClient(), []);
  const [step, setStep] = useState<'email' | 'code' | 'password' | 'done'>(
    'email',
  );
  // Veio de Configurações → Sua conta: e-mail fixo e código mesmo logado.
  const [fromAccount, setFromAccount] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Com sessão (recarregou depois do código), falta só a senha.
  useEffect(() => {
    let alive = true;
    const account = new URLSearchParams(window.location.search).has('conta');
    void client.auth.getSession().then(({ data }) => {
      if (!alive || !data.session) return;
      if (account && data.session.user.email) {
        setFromAccount(true);
        setEmail(data.session.user.email);
      } else setStep('password');
    });
    return () => {
      alive = false;
    };
  }, [client]);

  async function send() {
    const { error } = await client.auth.resetPasswordForEmail(email.trim());
    return error
      ? 'Não foi possível enviar agora. Espere um minuto e tente de novo.'
      : '';
  }

  async function verify(code: string) {
    const { error } = await client.auth.verifyOtp({
      email: email.trim(),
      token: code,
      type: 'recovery',
    });
    if (error) return 'Código errado ou vencido. Confira ou peça outro.';
    setStep('password');
    return '';
  }

  async function submit(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    if (step === 'email') {
      const error = await send();
      if (error) setMessage(error);
      else setStep('code');
    } else {
      const { error } = await client.auth.updateUser({ password });
      if (!error) {
        if (fromAccount) {
          setBusy(false);
          setStep('done');
          return;
        }
        window.location.replace('/');
        return;
      }
      setMessage(
        /different from the old/i.test(error.message)
          ? 'Escolha uma senha diferente da anterior.'
          : /session/i.test(error.message)
            ? 'O pedido venceu. Peça outro código.'
            : 'Não foi possível trocar a senha. Tente outra, mais longa.',
      );
    }
    setBusy(false);
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4 text-foreground">
      <section className="w-full max-w-md rounded-[28px] border bg-card px-6 pt-6 pb-7">
        <VetraMark className="size-9" />
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">
          {step === 'done'
            ? 'Senha trocada'
            : step === 'password'
              ? 'Escolha a senha nova'
              : fromAccount
                ? 'Trocar a senha'
                : 'Recuperar a senha'}
        </h1>
        {step !== 'code' && (
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {step === 'done'
              ? 'Use a senha nova da próxima vez que entrar.'
              : step === 'password'
                ? 'Pelo menos 8 caracteres.'
                : fromAccount
                  ? 'Vamos enviar um código para o e-mail da sua conta.'
                  : 'Informe o e-mail da conta para receber um código.'}
          </p>
        )}
        {step === 'code' ? (
          <div className="mt-3">
            <EmailCodeForm
              email={email.trim()}
              submitLabel="Continuar"
              onVerify={verify}
              onResend={send}
              onBack={fromAccount ? undefined : () => setStep('email')}
            />
          </div>
        ) : step === 'done' ? null : (
          <form className="mt-5 grid gap-3.5" onSubmit={submit}>
            {step === 'email' && (
              <Input
                type="email"
                aria-label="E-mail"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="voce@email.com"
                required
                readOnly={fromAccount}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={FIELD}
              />
            )}
            {step === 'password' && (
              <Input
                type="password"
                aria-label="Senha nova"
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={FIELD}
              />
            )}
            {message && (
              <p role="alert" className="rounded-2xl bg-muted p-3 text-sm">
                {message}
              </p>
            )}
            <Button
              type="submit"
              disabled={busy}
              className="h-[50px] rounded-full text-base"
            >
              {busy
                ? 'Aguarde…'
                : step === 'email'
                  ? 'Enviar código'
                  : 'Salvar senha'}
            </Button>
          </form>
        )}
        <p className="mt-4 flex justify-center text-sm text-muted-foreground">
          {fromAccount ? (
            // Recarrega de propósito: o código abriu outra sessão, e o
            // bloqueio por biometria precisa ser conferido de novo.
            <button
              type="button"
              onClick={() =>
                window.location.assign('/configuracoes?secao=conta')
              }
              className="underline-offset-4 hover:underline"
            >
              Voltar para a conta
            </button>
          ) : (
            <Link href="/auth" className="underline-offset-4 hover:underline">
              Voltar para entrar
            </Link>
          )}
        </p>
      </section>
    </main>
  );
}
