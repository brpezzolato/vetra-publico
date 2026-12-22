-- Quanto do valor do dia veio dos benefícios (lib/daily-allowance.ts). Com a
-- parte separada, ligar ou desligar um benefício no meio do dia muda o valor
-- de hoje sem mexer nos dias que já passaram. Pode rodar mais de uma vez.
begin;

alter table public.daily_allowances
  add column if not exists benefit_allowance numeric(18,2) not null default 0;
alter table public.daily_allowances
  drop constraint if exists daily_allowances_benefit_check;
alter table public.daily_allowances
  add constraint daily_allowances_benefit_check check (benefit_allowance >= 0);

commit;

-- A API do Supabase passa a enxergar a coluna nova na hora.
notify pgrst, 'reload schema';
