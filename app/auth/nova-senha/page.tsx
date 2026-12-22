'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { EmailCodeForm } from '@/components/email-code-form';
import { VetraMark } from '@/components/vetra-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';

/* Senha nova, por código: um link abriria o Safari em vez do app instalado no
   iPhone, e a sessão não voltaria para cá. Serve para quem esqueceu a senha e
   para quem já entrou: nos dois casos o código do e-mail vem antes. */

const FIELD = 'h-12 rounded-2xl px-4 text-base';
/** Código conferido há pouco: recarregar a tela não pede outro. */
const VERIFIED_KEY = 'vetra:password-code-at';
const VERIFIED_MS = 10 * 60_000;

const recentlyVerified = () => {
  try {
    const at = Number(sessionStorage.getItem(VERIFIED_KEY));
    return at > 0 && Date.now() - at < VERIFIED_MS;
  } catch {
    return false;
  }
};
const markVerified = (verified: boolean) => {
  try {
    if (verified) sessionStorage.setItem(VERIFIED_KEY, String(Date.now()));
    else sessionStorage.removeItem(VERIFIED_KEY);
  } catch {}
};

const TITLES = {
  email: 'Trocar a senha',
  code: 'Trocar a senha',
  password: 'Escolha a senha nova',
  done: 'Senha trocada',
};

export default function NewPasswordPage() {
  const client = useMemo(() => createClient(), []);
  const [step, setStep] = useState<keyof typeof TITLES>('email');
  const [email, setEmail] = useState('');
  // Já entrou: o código só pode ir para o e-mail da própria conta.
  const [signedIn, setSignedIn] = useState(false);
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void client.auth.getSession().then(({ data }) => {
      if (!alive || !data.session) return;
      setEmail(data.session.user.email ?? '');
      setSignedIn(true);
      if (recentlyVerified()) setStep('password');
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
    markVerified(true);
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
        markVerified(false);
        setPassword('');
        setStep('done');
      } else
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
          {TITLES[step]}
        </h1>
        {step !== 'code' && (
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {step === 'done' ? (
              'Use a senha nova da próxima vez que entrar.'
            ) : step === 'password' ? (
              'Pelo menos 8 caracteres.'
            ) : signedIn ? (
              <>
                O código vai para{' '}
                <span className="break-all text-foreground">{email}</span>.
              </>
            ) : (
              'Informe o e-mail da conta para receber um código.'
            )}
          </p>
        )}
        {step === 'code' ? (
          <div className="mt-3">
            <EmailCodeForm
              email={email.trim()}
              submitLabel="Continuar"
              onVerify={verify}
              onResend={send}
              onBack={signedIn ? undefined : () => setStep('email')}
            />
          </div>
        ) : step === 'done' ? (
          <Button
            className="mt-5 h-[50px] w-full rounded-full text-base"
            onClick={() => window.location.replace('/')}
          >
            Ir para o Vetra
          </Button>
        ) : (
          <form className="mt-5 grid gap-3.5" onSubmit={submit}>
            {step === 'email' && !signedIn && (
              <Input
                type="email"
                aria-label="E-mail"
                autoComplete="username"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="voce@email.com"
                required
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
        {step !== 'done' && (
          <p className="mt-4 flex justify-center text-sm text-muted-foreground">
            <Link
              href={signedIn ? '/configuracoes?secao=conta' : '/auth'}
              className="underline-offset-4 hover:underline"
            >
              {signedIn ? 'Cancelar' : 'Voltar para entrar'}
            </Link>
          </p>
        )}
      </section>
    </main>
  );
}
