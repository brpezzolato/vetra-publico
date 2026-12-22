'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { EmailCodeForm } from '@/components/email-code-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/* Login "Barras como arte": as barras do logo grandes no alto, em vidro (duas
   foscas, uma sólida), a frase na frente, o nome Vetra embaixo e o formulário
   numa folha. Mostrar senha, autocompletar do iPhone e erros em português. */

/** Erros do Supabase Auth em português; o resto vira mensagem genérica. */
function authError(message: string) {
  const text = message.toLowerCase();
  if (text.includes('invalid login credentials'))
    return 'E-mail ou senha incorretos.';
  if (text.includes('email not confirmed'))
    return 'Confirme o seu e-mail antes de entrar.';
  if (text.includes('already registered') || text.includes('already exists'))
    return 'Já existe uma conta com esse e-mail. Entre com ela.';
  if (text.includes('password should be at least'))
    return 'A senha precisa de pelo menos 8 caracteres.';
  if (text.includes('rate limit') || text.includes('too many'))
    return 'Muitas tentativas seguidas. Espere um pouco e tente de novo.';
  if (text.includes('network') || text.includes('fetch'))
    return 'Sem conexão. Confira a internet e tente de novo.';
  return 'Não foi possível entrar agora. Tente de novo.';
}

/** Erros ao conferir ou pedir o código. */
const codeError = (message: string) =>
  /expired|invalid/i.test(message)
    ? 'Código errado ou vencido. Confira ou peça outro.'
    : /security purposes|rate limit|too many/i.test(message)
      ? 'Muitos pedidos seguidos. Espere um pouco e tente de novo.'
      : 'Não foi possível agora. Confira a internet e tente de novo.';

export default function AuthPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  // Conta criada (ou ainda não confirmada): falta o código do e-mail.
  const [confirming, setConfirming] = useState(false);
  // Já tem sessão: não há o que fazer aqui.
  useEffect(() => {
    let alive = true;
    void createClient()
      .auth.getSession()
      .then(({ data }) => {
        if (alive && data.session) router.replace('/');
      });
    return () => {
      alive = false;
    };
  }, [router]);
  async function submit(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    const supabase = createClient();
    const address = email.trim();
    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({
        email: address,
        password,
      });
      if (error?.message.toLowerCase().includes('email not confirmed')) {
        // Quem fechou a tela antes de digitar o código recebe outro.
        const sent = await supabase.auth.resend({
          type: 'signup',
          email: address,
        });
        setLoading(false);
        // Recusado por pressa: o código anterior acabou de sair e ainda vale.
        if (sent.error && !/security purposes/i.test(sent.error.message))
          return setMessage(codeError(sent.error.message));
        return setConfirming(true);
      }
      setLoading(false);
      if (error) return setMessage(authError(error.message));
    } else {
      const { data, error } = await supabase.auth.signUp({
        email: address,
        password,
      });
      setLoading(false);
      if (error) return setMessage(authError(error.message));
      // O Supabase não acusa e-mail repetido: devolve um usuário sem identidade.
      if (data.user && !data.user.identities?.length)
        return setMessage(authError('already registered'));
      if (!data.session) return setConfirming(true);
    }
    router.replace('/');
    router.refresh();
  }
  async function verify(code: string) {
    const { error } = await createClient().auth.verifyOtp({
      email: email.trim(),
      token: code,
      type: 'email',
    });
    if (error) return codeError(error.message);
    router.replace('/');
    router.refresh();
    return '';
  }
  async function resend() {
    const { error } = await createClient().auth.resend({
      type: 'signup',
      email: email.trim(),
    });
    return error ? codeError(error.message) : '';
  }
  return (
    <main className="relative flex min-h-dvh flex-col overflow-x-clip bg-background text-foreground">
      {/* Medidas fixas da prévia aprovada (barras 70px de largura, 120/190/260 de
          altura, 16px de espaço, frase em 30px a 300px do topo). Nada escala: quem
          aperta é a folha. A área segura do topo desce tudo junto. */}
      <div className="relative mx-auto w-full max-w-md">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[calc(env(safe-area-inset-top)+40px)] -right-[30px] flex items-end gap-4"
        >
          <span className="block h-[120px] w-[70px] rounded-[22px] border border-foreground/[0.14] bg-foreground/[0.08]" />
          <span className="block h-[190px] w-[70px] rounded-[22px] border border-foreground/[0.16] bg-foreground/[0.1]" />
          <span className="block h-[260px] w-[70px] rounded-[22px] bg-linear-to-b from-foreground to-foreground/85" />
        </div>
        {/* Placa de vidro fosco à frente do fundo: barras vistas através dela,
            frase e formulário nítidos por cima. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-[-50vw] top-0 h-[calc(env(safe-area-inset-top)+340px)] bg-linear-to-b from-white/[0.06] via-white/[0.02] to-transparent backdrop-blur-[6px] backdrop-saturate-150"
        />
        <div className="relative px-6 pt-[calc(env(safe-area-inset-top)+234px)]">
          <h1 className="relative text-[30px] leading-[1.1] font-semibold tracking-[-0.03em]">
            Seu dinheiro,
            <br />
            visto por inteiro.
          </h1>
          <p className="relative mt-3 text-xl font-semibold tracking-[-0.04em]">
            Vetra
          </p>
        </div>
      </div>

      {/* Formulário num card logo abaixo do nome, com 16px de margem no celular. */}
      {/* No Safari a barra de endereço flutuante cobre a base: espaço extra embaixo. */}
      <section className="relative mx-4 mt-8 mb-[max(1rem,env(safe-area-inset-bottom))] rounded-[28px] border bg-card px-6 pt-6 pb-7 max-md:[@media(display-mode:browser)]:mb-24 sm:mx-auto sm:w-full sm:max-w-md md:mt-10 md:mb-10">
        <h2 className="sr-only">
          {confirming
            ? 'Confirmar o e-mail'
            : mode === 'login'
              ? 'Entrar'
              : 'Criar sua conta'}
        </h2>
        {confirming ? (
          <EmailCodeForm
            email={email.trim()}
            submitLabel="Confirmar e entrar"
            onVerify={verify}
            onResend={resend}
            onBack={() => setConfirming(false)}
          />
        ) : (
          <>
            <form className="grid gap-3.5" onSubmit={submit}>
              <div className="grid gap-1.5">
                <label htmlFor="auth-email" className="text-[13px] font-medium">
                  E-mail
                </label>
                <Input
                  type="email"
                  id="auth-email"
                  name="email"
                  autoComplete={mode === 'login' ? 'username' : 'email'}
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="voce@email.com"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-12 rounded-2xl px-4 text-base"
                />
              </div>
              <div className="grid gap-1.5">
                <label
                  htmlFor="auth-password"
                  className="text-[13px] font-medium"
                >
                  Senha
                </label>
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    id="auth-password"
                    name="password"
                    autoComplete={
                      mode === 'login' ? 'current-password' : 'new-password'
                    }
                    minLength={mode === 'signup' ? 8 : 6}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-12 rounded-2xl px-4 pr-12 text-base"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground"
                    aria-label={
                      showPassword ? 'Esconder a senha' : 'Mostrar a senha'
                    }
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((value) => !value)}
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </div>
              {mode === 'login' ? (
                <Link
                  href="/auth/nova-senha"
                  className="-mt-1 justify-self-start text-[13px] text-muted-foreground underline-offset-4 hover:underline"
                >
                  Esqueci a senha
                </Link>
              ) : (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Ao criar a conta, você aceita os{' '}
                  <Link href="/termos" className="text-foreground underline">
                    Termos de uso
                  </Link>{' '}
                  e a{' '}
                  <Link
                    href="/privacidade"
                    className="text-foreground underline"
                  >
                    Política de privacidade
                  </Link>
                  .
                </p>
              )}
              {message && (
                <p role="alert" className="rounded-2xl bg-muted p-3 text-sm">
                  {message}
                </p>
              )}
              <Button
                type="submit"
                disabled={loading}
                className="h-[50px] rounded-full text-base"
              >
                {loading
                  ? 'Aguarde…'
                  : mode === 'login'
                    ? 'Entrar'
                    : 'Criar conta'}
              </Button>
            </form>
            <p className="mt-3.5 text-center text-sm text-muted-foreground">
              {mode === 'login' ? 'Ainda não tem conta?' : 'Já tem uma conta?'}{' '}
              <button
                type="button"
                className="font-medium text-foreground underline-offset-4 hover:underline"
                onClick={() => {
                  setMode(mode === 'login' ? 'signup' : 'login');
                  setMessage('');
                }}
              >
                {mode === 'login' ? 'Criar conta' : 'Entrar'}
              </button>
            </p>
          </>
        )}
      </section>
    </main>
  );
}
