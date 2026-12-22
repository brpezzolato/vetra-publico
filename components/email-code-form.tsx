'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** O Supabase recusa outro envio para o mesmo e-mail antes disto. */
const RESEND_SECONDS = 60;

/** Digitar o código que chegou por e-mail, com reenvio. As duas ações
 * devolvem a mensagem de erro, ou vazio se deu certo. */
export function EmailCodeForm({
  email,
  submitLabel,
  onVerify,
  onResend,
  onBack,
}: {
  email: string;
  submitLabel: string;
  onVerify: (code: string) => Promise<string>;
  onResend: () => Promise<string>;
  /** Sem ele, o e-mail é fixo e não há "Trocar e-mail". */
  onBack?: () => void;
}) {
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait(wait - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  async function submit(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    const error = await onVerify(code);
    if (error) {
      setMessage(error);
      setBusy(false);
    }
  }

  async function resend() {
    if (busy || wait > 0) return;
    setBusy(true);
    setMessage('');
    const error = await onResend();
    setMessage(error || 'Código novo enviado. O anterior não vale mais.');
    if (!error) {
      setCode('');
      setWait(RESEND_SECONDS);
    }
    setBusy(false);
  }

  return (
    <form className="grid gap-3.5" onSubmit={submit}>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Digite o código enviado para{' '}
        <span className="break-all text-foreground">{email}</span>. Não chegou?
        Olhe também no spam.
      </p>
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
        className="h-14 rounded-2xl px-4 text-center text-2xl font-semibold tracking-[0.3em] tabular-nums placeholder:text-base placeholder:font-normal placeholder:tracking-normal md:text-2xl"
      />
      {message && (
        <p role="alert" className="rounded-2xl bg-muted p-3 text-sm">
          {message}
        </p>
      )}
      <Button
        type="submit"
        disabled={busy || code.length < 6}
        className="h-[50px] rounded-full text-base"
      >
        {busy ? 'Aguarde…' : submitLabel}
      </Button>
      <p className="flex justify-center gap-5 text-sm text-muted-foreground">
        <button
          type="button"
          disabled={busy || wait > 0}
          onClick={() => void resend()}
          className="tabular-nums underline-offset-4 enabled:hover:underline disabled:opacity-60"
        >
          {wait > 0 ? `Reenviar em ${wait}s` : 'Reenviar código'}
        </button>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="underline-offset-4 hover:underline"
          >
            Trocar e-mail
          </button>
        )}
      </p>
    </form>
  );
}
