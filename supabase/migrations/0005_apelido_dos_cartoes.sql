-- Apelido da conta ou do cartão, só para exibição. O nome em `account` continua
-- sendo a chave que liga lançamentos e faturas. Pode rodar mais de uma vez.
begin;

alter table public.payment_cards add column if not exists nickname text;
alter table public.payment_cards
  drop constraint if exists payment_cards_nickname_check;
alter table public.payment_cards
  add constraint payment_cards_nickname_check check (
    nickname is null
    or (nickname = trim(nickname) and char_length(nickname) between 1 and 40)
  );
comment on column public.payment_cards.nickname is
  'Nome exibido no app no lugar de `account`. Nunca use para ligar dados.';

commit;

-- A API do Supabase passa a enxergar a coluna nova na hora.
notify pgrst, 'reload schema';
