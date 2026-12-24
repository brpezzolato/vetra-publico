-- Categorias criadas pela pessoa (Configurações → Categorias), somadas às fixas
-- de lib/expense-categories.ts. O gasto guarda o nome: remover daqui não muda o
-- que já foi lançado. Pode rodar mais de uma vez.
begin;

create table if not exists public.custom_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (name = trim(name) and char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);
create unique index if not exists custom_categories_user_name
  on public.custom_categories (user_id, lower(name));

alter table public.custom_categories enable row level security;
drop policy if exists owner_access on public.custom_categories;
create policy owner_access on public.custom_categories for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists biometric_gate on public.custom_categories;
create policy biometric_gate on public.custom_categories as restrictive for all to authenticated
  using ((select public.vetra_is_unlocked())) with check ((select public.vetra_is_unlocked()));

revoke all on public.custom_categories from anon, authenticated;
grant select, insert, delete on public.custom_categories to authenticated;
grant all on public.custom_categories to service_role;

-- "Limpar meus dados" passa a levar também as categorias criadas.
-- Sem security definer de propósito: o RLS continua valendo aqui dentro.
create or replace function public.clear_my_data()
 returns void
 language plpgsql
 set search_path to 'public'
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Entre novamente.'; end if;
  -- Travada, a sessão não enxerga as linhas: apagaria nada e pareceria certo.
  if not vetra_is_unlocked() then raise exception 'Desbloqueie o Vetra.'; end if;
  delete from financial_entries where user_id = me;
  delete from recurring_expenses where user_id = me;
  delete from card_invoice_payments where user_id = me;
  delete from card_cycles where user_id = me;
  delete from account_transfers where user_id = me;
  delete from balance_snapshots where user_id = me;
  delete from bank_earning_credits where user_id = me;
  delete from transactions where user_id = me;
  delete from piggy_banks where user_id = me;
  delete from payment_cards where user_id = me;
  delete from daily_allowances where user_id = me;
  delete from spending_room_exclusions where user_id = me;
  delete from installment_marks where user_id = me;
  delete from custom_categories where user_id = me;
  delete from merchant_rules where user_id = me;
  delete from merchant_aliases where user_id = me;
  delete from expense_reviews where user_id = me;
  delete from user_preferences where user_id = me;
  delete from app_notifications where user_id = me;
end $$;

revoke execute on function public.clear_my_data() from public, anon;
grant execute on function public.clear_my_data() to authenticated, service_role;

commit;

-- A API do Supabase passa a enxergar a tabela nova na hora.
notify pgrst, 'reload schema';
