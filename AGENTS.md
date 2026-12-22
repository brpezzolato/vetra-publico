# Como este projeto é trabalhado

Vetra público: tudo lançado à mão, cada pessoa com a sua conta. Não há conexão
com banco nem inteligência artificial; não traga nenhuma das duas para cá.

# Commits

Só com a conta do dono do repositório. Nunca acrescente coautor nem menção a IA.

# Credenciais e dados

- Nunca leia nem imprima `.env.local`. Rode com `node --env-file=.env.local`.
- A `SUPABASE_SERVICE_ROLE_KEY` ignora o RLS: só no servidor.
- Toda tabela nova nasce com RLS e entra no teste `supabase/schema.test.ts`.
- Nada de nome, valor ou lugar de gente real em código, teste ou exemplo.
- Guardou um dado novo? Atualize `app/privacidade`.

# Regras de interface

- Controle de formulário vem de `components/ui/`; nada de tag crua. Checkbox,
  rádio e switch usam `id` com `htmlFor`.
- Data em `components/date-input.tsx`, hora em `components/time-input.tsx`.
- Banco aparece pelo logo (`components/payment-card-icon.tsx`), nunca por arte
  de cartão.
- `vetra-glass` só em botão e chip de filtro.
- Não estilize tags soltas no CSS global.
- Nada acima do `AppHeader` pode ter `overflow-hidden`/`auto`: use
  `overflow-x-clip`.
- Carrossel horizontal no `ScrollArea` com `scroll-bleed`; altura máxima no
  `viewportClassName`.
- Dinheiro sempre dentro de `<Private>`.
- Ícones de lista em cinza, sem quadrado colorido.
