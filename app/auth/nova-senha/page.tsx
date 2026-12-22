'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { VetraMark } from '@/components/vetra-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';

/* Senha nova. O e-mail traz um link e um código: o link serve no mesmo
   navegador; o código serve em qualquer lugar, inclusive no app instalado no
   iPhone, onde o link abriria o Safari e a sessão não voltaria para cá. */

const FIELD = 'h-12 rounded-2xl px-4 text-base';

export default function NewPasswordPage() {
  const client = useMemo(() => createClient(), []);
  const [step, setStep] = useState<'email' | 'code' | 'password'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Aberta pelo link do e-mail, a sessão de recuperação já existe.
  useEffect(() => {
    let alive = true;
    void client.auth.getSession().then(({ data }) => {
      if (alive && data.session) setStep('password');
    });
    return () => {
      alive = false;
    };
  }, [client]);

  async function submit(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    if (step === 'email') {
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/nova-senha`,
      });
      if (error)
        setMessage(
          'Não foi possível enviar agora. Espere um minuto e tente de novo.',
        );
      else setStep('code');
    } else if (step === 'code') {
      const { error } = await client.auth.verifyOtp({
        email: email.trim(),
        token: code,
        type: 'recovery',
      });
      if (error) setMessage('Código errado ou vencido. Peça outro.');
      else setStep('password');
    } else {
      const { error } = await client.auth.updateUser({ password });
      if (!error) {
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
          {step === 'password' ? 'Escolha a senha nova' : 'Recuperar a senha'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {step === 'email'
            ? 'Informe o e-mail da conta para receber um código.'
            : step === 'code'
              ? `Se houver uma conta com ${email.trim()}, o e-mail chega em instantes. Digite o código que veio nele.`
              : 'Pelo menos 8 caracteres.'}
        </p>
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
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={FIELD}
            />
          )}
          {step === 'code' && (
            <Input
              aria-label="Código do e-mail"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Código"
              required
              minLength={6}
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, '').slice(0, 10))
              }
              className={`${FIELD} tracking-widest tabular-nums`}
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
                : step === 'code'
                  ? 'Continuar'
                  : 'Salvar senha'}
          </Button>
        </form>
        <p className="mt-4 flex justify-center gap-5 text-sm text-muted-foreground">
          {step === 'code' && (
            <button
              type="button"
              className="underline-offset-4 hover:underline"
              onClick={() => {
                setStep('email');
                setCode('');
                setMessage('');
              }}
            >
              Pedir outro
            </button>
          )}
          <Link href="/auth" className="underline-offset-4 hover:underline">
            Voltar para entrar
          </Link>
        </p>
      </section>
    </main>
  );
}
