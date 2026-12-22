-- "Limpar meus dados" (Configurações → Sua conta): apaga tudo o que a pessoa
-- lançou e mantém o login e o bloqueio por biometria. Uma função é uma
-- transação só: ou apaga tudo, ou nada. Pode rodar mais de uma vez.
begin;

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
  delete from merchant_rules where user_id = me;
  delete from merchant_aliases where user_id = me;
  delete from expense_reviews where user_id = me;
  delete from user_preferences where user_id = me;
  delete from app_notifications where user_id = me;
end $$;

revoke execute on function public.clear_my_data() from public, anon;
grant execute on function public.clear_my_data() to authenticated, service_role;

commit;

-- A API do Supabase passa a enxergar a função nova na hora.
notify pgrst, 'reload schema';
