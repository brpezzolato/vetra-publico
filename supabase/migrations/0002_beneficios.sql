-- Benefícios (vale-refeição, alimentação, transporte…): contas com `benefit`
-- preenchido (lib/benefits.ts). Pode rodar mais de uma vez.
begin;

alter table public.payment_cards add column if not exists benefit text;

alter table public.payment_cards drop constraint if exists payment_cards_benefit_check;
alter table public.payment_cards add constraint payment_cards_benefit_check check (
  benefit is null or (
    kind = 'account'
    and benefit in ('refeicao', 'alimentacao', 'transporte', 'combustivel', 'saude', 'cultura', 'educacao', 'livre', 'outro')
  )
);

-- Os bancos e as empresas de benefício do acervo (lib/banks.ts) e 'other'.
alter table public.payment_cards drop constraint if exists bank_id_is_known;
alter table public.payment_cards add constraint bank_id_is_known check (bank_id in (
  'nubank', 'itau', 'bradesco', 'caixa', 'banco-do-brasil', 'santander', 'inter', 'c6', 'btg', 'picpay', 'mercado-pago', 'pagbank', 'neon', 'sicoob', 'sicredi', 'pan', 'xp', 'safra', 'banrisul', 'bmg',
  'caju', 'ifood-beneficios', 'flash', 'pluxee', 'alelo', 'ticket', 'vr', 'swile', 'up-brasil', 'green-card', 'verocard', 'biz', 'yuo', 'valecard', 'le-card', 'top', 'riocard', 'jae',
  'other'
));

commit;

-- A API do Supabase passa a enxergar a coluna nova na hora.
notify pgrst, 'reload schema';
