# Vetra

Bancos, gastos, faturas, assinaturas e cofrinhos num lugar só, com tudo lançado
à mão. Cada pessoa cria a sua conta; nada se conecta ao banco.

Next.js 16, React 19, Tailwind 4, shadcn (Base UI) e Supabase.

## Rodar

```
npm install
npm run dev
```

Copie `.env.example` para `.env.local` e preencha. Para ver o app com dados
inventados, sem banco nenhum, rode com `NEXT_PUBLIC_VETRA_DEMO=1` (só funciona
fora de produção).

Conferir: `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`.

## Publicar

Atalho para os passos 1 a 5: preencha `.env.vetrapublico` (o Git ignora) com
`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_ACCESS_TOKEN`, `NEXT_PUBLIC_SITE_URL`,
`GMAIL_USER` e `GMAIL_APP_PASSWORD` e rode
`node --env-file=.env.vetrapublico scripts/setup-supabase.mjs`.

1. **Supabase:** crie um projeto só para este app e rode
   `supabase/migrations/0001_vetra.sql`, `0002_beneficios.sql`,
   `0003_limpar_dados.sql`, `0004_beneficio_no_valor_do_dia.sql`,
   `0005_apelido_dos_cartoes.sql` e `0006_categorias_criadas.sql`, nesta ordem, no SQL Editor.
2. **Authentication → URL Configuration:** Site URL = o endereço público.
3. **Authentication → Emails → SMTP:** ligue o SMTP próprio. Com Gmail:
   `smtp.gmail.com`, porta 465, o endereço como usuário e uma senha de app.
   O embutido do Supabase manda pouquíssimos e-mails por hora.
4. **Authentication → Emails → Templates:** cole `supabase/emails/`:
   `confirmar-cadastro.html` em Confirm signup e `recuperar-senha.html` em
   Reset password. Os dois mostram só o código, sem link.
5. **Authentication → Passwords:** mínimo de 8 caracteres.
6. **Vercel:** cadastre as variáveis de `.env.example` e publique a `main`.

## Onde fica cada coisa

- `lib/banks.ts`: a lista dos 20 bancos; logos em `public/bancos`.
- `lib/account-balance.ts`: saldo = saldo informado + o que entrou e saiu depois.
- `lib/card-invoices.ts`: em que fatura cada compra cai.
- `lib/benefit-cycle.ts`: valor do dia, previsão e ciclos dos benefícios.
- `lib/finance.ts`: rendimento estimado dos cofrinhos pelo CDI.
- `supabase/migrations`: tabelas, regras de acesso (RLS) e lembretes.
