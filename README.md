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

1. **Supabase:** crie um projeto só para este app e rode
   `supabase/migrations/0001_vetra.sql` inteiro no SQL Editor.
2. **Authentication → URL Configuration:** Site URL = o endereço público;
   em Redirect URLs, `https://SEU-ENDERECO/auth` e
   `https://SEU-ENDERECO/auth/nova-senha`.
3. **Authentication → Emails → Reset password:** o e-mail precisa mostrar o
   código, além do link, porque no app instalado no iPhone o link abre o Safari:

   ```html
   <h2>Recuperar a senha do Vetra</h2>
   <p>Seu código: <strong>{{ .Token }}</strong></p>
   <p>Ou <a href="{{ .ConfirmationURL }}">abra este link</a> no mesmo navegador.</p>
   ```

4. **Authentication → SMTP:** ligue um serviço de e-mail próprio. O embutido do
   Supabase é só para teste e limita muito os envios.
5. **Authentication → Passwords:** mínimo de 8 caracteres.
6. **Vercel:** cadastre as variáveis de `.env.example` e publique a `main`.

## Onde fica cada coisa

- `lib/banks.ts`: a lista dos 20 bancos; logos em `public/bancos`.
- `lib/account-balance.ts`: saldo = saldo informado + o que entrou e saiu depois.
- `lib/card-invoices.ts`: em que fatura cada compra cai.
- `lib/finance.ts`: rendimento estimado dos cofrinhos pelo CDI.
- `supabase/migrations`: tabelas, regras de acesso (RLS) e lembretes.
