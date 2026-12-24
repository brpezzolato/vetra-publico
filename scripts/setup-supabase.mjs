/**
 * Configura o Supabase do Vetra público de uma vez: tabelas, endereço do app,
 * envio de e-mail pelo Gmail e os modelos de supabase/emails. Pode repetir.
 *
 *   node --env-file=.env.vetrapublico scripts/setup-supabase.mjs
 *
 * Nunca imprime valor de variável, só o nome da que falta.
 */
import { readFileSync } from 'node:fs';

const env = (name) => process.env[name]?.trim() || '';
const url = env('NEXT_PUBLIC_SUPABASE_URL');
const token = env('SUPABASE_ACCESS_TOKEN');
const site = env('NEXT_PUBLIC_SITE_URL').replace(/\/+$/, '');
const gmail = env('GMAIL_USER');
const gmailPassword = env('GMAIL_APP_PASSWORD').replace(/\s/g, '');
const file = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const missing = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_ACCESS_TOKEN'].filter(
  (name) => !env(name),
);
if (missing.length) {
  console.error(`Falta preencher: ${missing.join(', ')}`);
  process.exit(1);
}
const ref = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec(url)?.[1];
if (!ref) {
  console.error('NEXT_PUBLIC_SUPABASE_URL não parece https://….supabase.co');
  process.exit(1);
}

/** Tira do texto qualquer segredo antes de mostrar um erro. */
const safe = (text) =>
  [token, gmailPassword, gmail]
    .filter(Boolean)
    .reduce((out, secret) => out.replaceAll(secret, '***'), text)
    .slice(0, 300);

async function api(method, path, body) {
  const request = {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  };
  const response = await fetch(
    `https://api.supabase.com/v1/projects/${ref}${path}`,
    request,
  );
  const text = await response.text();
  if (!response.ok) {
    let message = '';
    try {
      message = JSON.parse(text).message ?? '';
    } catch {}
    throw new Error(
      `Supabase respondeu ${response.status}. ${String(message)}`,
    );
  }
  return text ? JSON.parse(text) : null;
}
const sql = (query) => api('POST', '/database/query', { query });

try {
  const [{ ready }] = await sql(
    `select to_regclass('public.payment_cards') is not null as ready`,
  );
  if (ready) console.log('Tabelas: já existiam.');
  else {
    await sql(file('supabase/migrations/0001_vetra.sql'));
    console.log('Tabelas: criadas.');
  }
  await sql(file('supabase/migrations/0002_beneficios.sql'));
  console.log('Benefícios: prontos.');
  await sql(file('supabase/migrations/0003_limpar_dados.sql'));
  console.log('Limpar meus dados: pronto.');
  await sql(file('supabase/migrations/0004_beneficio_no_valor_do_dia.sql'));
  console.log('Benefício no valor do dia: pronto.');
  await sql(file('supabase/migrations/0005_apelido_dos_cartoes.sql'));
  console.log('Apelido dos cartões: pronto.');
  await sql(file('supabase/migrations/0006_categorias_criadas.sql'));
  console.log('Categorias criadas: prontas.');

  const auth = {
    mailer_autoconfirm: false,
    mailer_otp_length: 6,
    password_min_length: 8,
    mailer_subjects_confirmation: 'Seu código do Vetra',
    mailer_templates_confirmation_content: file(
      'supabase/emails/confirmar-cadastro.html',
    ),
    mailer_subjects_recovery: 'Código para trocar a sua senha',
    mailer_templates_recovery_content: file(
      'supabase/emails/recuperar-senha.html',
    ),
  };
  if (site)
    Object.assign(auth, {
      site_url: site,
      uri_allow_list: `${site}/auth,${site}/auth/nova-senha`,
    });
  else console.log('Endereço do app: pulado (falta NEXT_PUBLIC_SITE_URL).');
  const mail = gmail && gmailPassword;
  if (mail)
    Object.assign(auth, {
      smtp_host: 'smtp.gmail.com',
      smtp_port: '465',
      smtp_user: gmail,
      smtp_pass: gmailPassword,
      smtp_admin_email: gmail,
      smtp_sender_name: 'Vetra',
      rate_limit_email_sent: 100,
    });
  else console.log('Gmail: pulado (faltam GMAIL_USER e GMAIL_APP_PASSWORD).');
  await api('PATCH', '/config/auth', auth);
  console.log('Cadastro por código e modelos de e-mail: prontos.');
  if (mail) console.log('Envio pelo Gmail: ligado.');
} catch (error) {
  console.error(`Parou aqui: ${safe(error.message)}`);
  process.exitCode = 1;
}
