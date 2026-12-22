-- Vetra: o esquema inteiro, num arquivo só.
-- Rode uma vez num projeto novo do Supabase (SQL Editor ou `supabase db push`).
--
-- Regras que valem para todas as tabelas de dados:
--  * a pessoa só enxerga e muda as linhas com o próprio user_id (RLS);
--  * com o bloqueio por biometria ligado, nada responde até desbloquear
--    (política restritiva `biometric_gate`);
--  * apagar a conta em auth.users apaga tudo dela (on delete cascade).

create table public.piggy_banks (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  bank text not null,
  name text not null,
  product text not null,
  cdi_percentage numeric(7,3) not null,
  tax_rule text not null default 'Regressivo',
  iof_rule text not null,
  accrues_on_deposit_day boolean not null default false,
  rate_limit numeric(18,2),
  excess_rate numeric(7,3) not null default 100,
  policy_version text not null,
  policy_started_at date,
  policy_ends_at date,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  show_on_home boolean not null default true,
  show_on_vaults boolean not null default true,
  show_on_summary boolean not null default true,
  iof_exempt boolean not null default false,
  constraint piggy_banks_pkey PRIMARY KEY (id),
  constraint piggy_banks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint piggy_banks_cdi_percentage_check CHECK ((cdi_percentage > (0)::numeric)),
  constraint piggy_banks_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 80))),
  constraint piggy_banks_rate_limit_check CHECK (((rate_limit IS NULL) OR (rate_limit >= (0)::numeric))),
  constraint piggy_banks_bank_check check (length(trim(bank)) between 1 and 40)
);
create index piggy_banks_user_id_idx ON public.piggy_banks USING btree (user_id);

create table public.transactions (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  piggy_bank_id uuid not null,
  kind text not null,
  amount numeric(18,2) not null,
  occurred_at timestamptz not null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  account text,
  constraint transactions_pkey PRIMARY KEY (id),
  constraint transactions_piggy_bank_id_fkey FOREIGN KEY (piggy_bank_id) REFERENCES public.piggy_banks(id) ON DELETE CASCADE,
  constraint transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint transactions_amount_check CHECK ((amount > (0)::numeric)),
  constraint transactions_kind_check CHECK ((kind = ANY (ARRAY['deposit', 'withdrawal', 'adjustment']))),
  constraint transactions_note_check CHECK (((note IS NULL) OR (char_length(note) <= 300))),
  constraint transactions_account_check check (account is null or length(trim(account)) between 1 and 80)
);
create index transactions_bank_date_idx ON public.transactions USING btree (piggy_bank_id, occurred_at);
create index transactions_user_id_idx ON public.transactions USING btree (user_id);

create table public.balance_snapshots (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  piggy_bank_id uuid not null,
  snapshot_date date not null,
  gross_balance numeric(18,2) not null,
  net_balance numeric(18,2) not null,
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  iof numeric(18,2),
  income_tax numeric(18,2),
  constraint balance_snapshots_piggy_bank_id_snapshot_date_key UNIQUE (piggy_bank_id, snapshot_date),
  constraint balance_snapshots_pkey PRIMARY KEY (id),
  constraint balance_snapshots_piggy_bank_id_fkey FOREIGN KEY (piggy_bank_id) REFERENCES public.piggy_banks(id) ON DELETE CASCADE,
  constraint balance_snapshots_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint balance_snapshots_gross_balance_check CHECK ((gross_balance >= (0)::numeric)),
  constraint balance_snapshots_net_balance_check CHECK ((net_balance >= (0)::numeric)),
  constraint balance_snapshots_tax_breakdown_valid CHECK ((((iof IS NULL) = (income_tax IS NULL)) AND ((iof IS NULL) OR ((iof >= (0)::numeric) AND (income_tax >= (0)::numeric) AND ((iof + income_tax) = (gross_balance - net_balance))))))
);
create index snapshots_bank_date_idx ON public.balance_snapshots USING btree (piggy_bank_id, snapshot_date);

create table public.bank_earning_credits (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  piggy_bank_id uuid not null,
  occurred_at timestamptz not null,
  net_amount numeric(18,2) not null,
  source text not null,
  created_at timestamptz not null default now(),
  constraint bank_earning_credits_piggy_bank_id_occurred_at_key UNIQUE (piggy_bank_id, occurred_at),
  constraint bank_earning_credits_pkey PRIMARY KEY (id),
  constraint bank_earning_credits_piggy_bank_id_fkey FOREIGN KEY (piggy_bank_id) REFERENCES public.piggy_banks(id) ON DELETE CASCADE,
  constraint bank_earning_credits_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint bank_earning_credits_net_amount_check CHECK ((net_amount > (0)::numeric)),
  constraint bank_earning_credits_source_check CHECK (((char_length(source) >= 1) AND (char_length(source) <= 300)))
);
create index bank_earning_credits_user_idx ON public.bank_earning_credits USING btree (user_id);

create table public.recurring_expenses (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  merchant text not null,
  account text not null,
  amount numeric(18,2) not null,
  next_date date not null,
  billing_day integer not null,
  active boolean not null default true,
  paid_by_me boolean not null default true,
  frequency text not null default 'monthly',
  category text not null default 'Assinaturas',
  notes text,
  updated_at timestamptz not null default now(),
  constraint recurring_expenses_user_id_merchant_account_key UNIQUE (user_id, merchant, account),
  constraint recurring_expenses_pkey PRIMARY KEY (id),
  constraint recurring_expenses_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint recurring_expenses_account_check CHECK (((length(TRIM(BOTH FROM account)) >= 1) AND (length(TRIM(BOTH FROM account)) <= 80))),
  constraint recurring_expenses_amount_check CHECK ((amount > (0)::numeric)),
  constraint recurring_expenses_billing_day_check CHECK (((billing_day >= 1) AND (billing_day <= 31))),
  constraint recurring_expenses_category_check CHECK (((length(TRIM(BOTH FROM category)) >= 1) AND (length(TRIM(BOTH FROM category)) <= 80))),
  constraint recurring_expenses_frequency_check CHECK ((frequency = ANY (ARRAY['monthly', 'yearly']))),
  constraint recurring_expenses_merchant_check CHECK (((length(TRIM(BOTH FROM merchant)) >= 1) AND (length(TRIM(BOTH FROM merchant)) <= 160))),
  constraint recurring_expenses_notes_check CHECK (((notes IS NULL) OR (length(notes) <= 500)))
);

create table public.financial_entries (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  entry_type text not null,
  amount numeric(18,2) not null,
  description text not null,
  category text not null default 'Outros',
  account text not null default 'Não informada',
  occurred_at timestamptz not null,
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  notes text not null default '',
  installment_group_id uuid,
  installment_number integer,
  installment_total integer,
  installment_purchase_total numeric(18,2),
  invoice_due_override date,
  excluded_from_totals boolean not null default false,
  split_share numeric(18,2),
  split_people smallint,
  excluded_from_daily boolean not null default false,
  recurring_expense_id uuid,
  recurring_dismissed boolean not null default false,
  constraint financial_entries_pkey PRIMARY KEY (id),
  constraint financial_entries_recurring_expense_id_fkey FOREIGN KEY (recurring_expense_id) REFERENCES public.recurring_expenses(id) ON DELETE SET NULL,
  constraint financial_entries_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint financial_entries_account_check CHECK (((char_length(account) >= 1) AND (char_length(account) <= 80))),
  constraint financial_entries_amount_check CHECK ((amount > (0)::numeric)),
  constraint financial_entries_category_check CHECK (((char_length(category) >= 1) AND (char_length(category) <= 80))),
  constraint financial_entries_description_check CHECK (((char_length(description) >= 1) AND (char_length(description) <= 160))),
  constraint financial_entries_entry_type_check CHECK ((entry_type = ANY (ARRAY['income', 'expense']))),
  constraint financial_entries_installment_metadata_check CHECK ((((installment_group_id IS NULL) AND (installment_number IS NULL) AND (installment_total IS NULL) AND (installment_purchase_total IS NULL)) OR ((installment_group_id IS NOT NULL) AND ((installment_number >= 1) AND (installment_number <= installment_total)) AND ((installment_total >= 2) AND (installment_total <= 120)) AND (installment_purchase_total > (0)::numeric)))),
  constraint financial_entries_notes_check CHECK ((char_length(notes) <= 2000)),
  constraint financial_entries_split_people_check CHECK (((split_people IS NULL) OR ((split_people >= 2) AND (split_people <= 50)))),
  constraint financial_entries_split_share_check CHECK (((split_share IS NULL) OR (split_share >= (0)::numeric))),
  constraint financial_entries_source_check check (source = 'manual')
);
create unique index financial_entries_installment_unique ON public.financial_entries USING btree (user_id, installment_group_id, installment_number) WHERE (installment_group_id IS NOT NULL);
create index financial_entries_invoice_override_idx ON public.financial_entries USING btree (user_id, account, invoice_due_override) WHERE (invoice_due_override IS NOT NULL);
create index financial_entries_recurring_expense_idx ON public.financial_entries USING btree (recurring_expense_id) WHERE (recurring_expense_id IS NOT NULL);
create index financial_entries_user_date_idx ON public.financial_entries USING btree (user_id, occurred_at DESC);

create table public.payment_cards (
  user_id uuid not null,
  account text not null,
  bank_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  show_in_invoices boolean not null default true,
  credit_limit numeric(18,2),
  kind text not null,
  opening_balance numeric(18,2),
  opening_at timestamptz,
  constraint payment_cards_pkey PRIMARY KEY (user_id, account),
  constraint payment_cards_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint payment_cards_account_check CHECK (((account = TRIM(BOTH FROM account)) AND ((char_length(account) >= 1) AND (char_length(account) <= 80)) AND (account <> 'Não informada'))),
  constraint payment_cards_credit_limit_check CHECK (((credit_limit IS NULL) OR (credit_limit >= (0)::numeric))),
  constraint payment_cards_kind_check check (kind in ('credit', 'account')),
  -- Os 20 bancos do acervo (lib/banks.ts) e 'other'.
  constraint bank_id_is_known check (bank_id in ('nubank', 'itau', 'bradesco', 'caixa', 'banco-do-brasil', 'santander', 'inter', 'c6', 'btg', 'picpay', 'mercado-pago', 'pagbank', 'neon', 'sicoob', 'sicredi', 'pan', 'xp', 'safra', 'banrisul', 'bmg', 'other')),
  -- Conta tem saldo informado e o instante dele; cartão tem limite.
  constraint payment_cards_kind_fields check (case kind when 'account' then opening_balance is not null and opening_at is not null and credit_limit is null else opening_balance is null and opening_at is null end)
);

create table public.card_cycles (
  user_id uuid not null,
  account text not null,
  kind text not null,
  closing_day integer not null,
  due_day integer not null,
  closing_offset_days integer,
  due_rolls_forward boolean not null default false,
  constraint card_cycles_pkey PRIMARY KEY (user_id, account),
  constraint card_cycles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint card_cycles_account_check CHECK (((length(TRIM(BOTH FROM account)) >= 1) AND (length(TRIM(BOTH FROM account)) <= 80))),
  constraint card_cycles_closing_day_check CHECK (((closing_day >= 1) AND (closing_day <= 31))),
  constraint card_cycles_closing_offset_days_check CHECK (((closing_offset_days >= 1) AND (closing_offset_days <= 15))),
  constraint card_cycles_due_day_check CHECK (((due_day >= 1) AND (due_day <= 31))),
  constraint card_cycles_kind_check CHECK ((kind = ANY (ARRAY['credit', 'benefit', 'debit'])))
);

create table public.card_invoice_payments (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  account text not null,
  invoice_due date not null,
  amount numeric(18,2) not null,
  paid_at timestamptz not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_from text,
  constraint card_invoice_payments_pkey PRIMARY KEY (id),
  constraint card_invoice_payments_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint card_invoice_payments_account_check CHECK (((length(TRIM(BOTH FROM account)) >= 1) AND (length(TRIM(BOTH FROM account)) <= 80))),
  constraint card_invoice_payments_amount_check CHECK ((amount > (0)::numeric)),
  constraint card_invoice_payments_notes_check CHECK (((notes IS NULL) OR (length(notes) <= 300))),
  constraint card_invoice_payments_paid_from_check check (paid_from is null or length(trim(paid_from)) between 1 and 80)
);
create index card_invoice_payments_lookup_idx ON public.card_invoice_payments USING btree (user_id, account, invoice_due, paid_at DESC);

create table public.daily_allowances (
  user_id uuid not null,
  day date not null,
  allowance numeric(18,2) not null,
  created_at timestamptz not null default now(),
  constraint daily_allowances_pkey PRIMARY KEY (user_id, day),
  constraint daily_allowances_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint daily_allowances_allowance_check CHECK ((allowance >= (0)::numeric))
);

create table public.spending_room_exclusions (
  user_id uuid not null,
  kind text not null,
  key text not null,
  constraint spending_room_exclusions_pkey PRIMARY KEY (user_id, kind, key),
  constraint spending_room_exclusions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint spending_room_exclusions_key_check CHECK (((length(TRIM(BOTH FROM key)) >= 1) AND (length(TRIM(BOTH FROM key)) <= 80))),
  constraint spending_room_exclusions_kind_check CHECK ((kind = ANY (ARRAY['account', 'card'])))
);

create table public.installment_marks (
  user_id uuid not null,
  plan text not null,
  number integer not null,
  marked_at timestamptz not null default now(),
  constraint installment_marks_pkey PRIMARY KEY (user_id, plan, number),
  constraint installment_marks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint installment_marks_number_check CHECK (((number >= 1) AND (number <= 120))),
  constraint installment_marks_plan_check CHECK (((length(plan) >= 3) AND (length(plan) <= 300)))
);

create table public.merchant_rules (
  user_id uuid not null,
  merchant text not null,
  category text not null,
  constraint merchant_rules_pkey PRIMARY KEY (user_id, merchant),
  constraint merchant_rules_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint merchant_rules_category_check CHECK (((length(TRIM(BOTH FROM category)) >= 1) AND (length(TRIM(BOTH FROM category)) <= 80))),
  constraint merchant_rules_merchant_check CHECK (((length(TRIM(BOTH FROM merchant)) >= 1) AND (length(TRIM(BOTH FROM merchant)) <= 160)))
);

create table public.merchant_aliases (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  match text not null,
  pattern text not null,
  name text not null,
  category text,
  created_at timestamptz not null default now(),
  constraint merchant_aliases_user_id_match_pattern_key UNIQUE (user_id, match, pattern),
  constraint merchant_aliases_pkey PRIMARY KEY (id),
  constraint merchant_aliases_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint merchant_aliases_category_check CHECK (((category IS NULL) OR ((length(TRIM(BOTH FROM category)) >= 1) AND (length(TRIM(BOTH FROM category)) <= 80)))),
  constraint merchant_aliases_match_check CHECK ((match = ANY (ARRAY['exact', 'prefix', 'contains']))),
  constraint merchant_aliases_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 160))),
  constraint merchant_aliases_pattern_check CHECK (((length(pattern) >= 2) AND (length(pattern) <= 160)))
);

create table public.expense_reviews (
  user_id uuid not null,
  pair_key text not null,
  constraint expense_reviews_pkey PRIMARY KEY (user_id, pair_key),
  constraint expense_reviews_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint expense_reviews_pair_key_check CHECK (((length(pair_key) >= 1) AND (length(pair_key) <= 80)))
);

create table public.user_preferences (
  user_id uuid not null default auth.uid(),
  key text not null,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  constraint user_preferences_pkey PRIMARY KEY (user_id, key),
  constraint user_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint user_preferences_key_check CHECK ((key ~ '^[a-z][a-z0-9_-]{0,39}$')),
  constraint user_preferences_value_check CHECK (((jsonb_typeof(value) = 'object') AND (pg_column_size(value) <= 2048)))
);

create table public.app_notifications (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  event_key text not null,
  kind text not null,
  title text not null,
  body text not null,
  href text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  archived_at timestamptz,
  constraint app_notifications_user_id_event_key_key UNIQUE (user_id, event_key),
  constraint app_notifications_pkey PRIMARY KEY (id),
  constraint app_notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint app_notifications_href_check check (href in ('/', '/financeiro', '/cofrinhos', '/configuracoes', '/faturas', '/assinaturas')),
  constraint app_notifications_kind_check check (kind in ('expense', 'earning', 'reminder'))
);
create index app_notifications_user_active ON public.app_notifications USING btree (user_id, created_at DESC) WHERE (archived_at IS NULL);
create index app_notifications_user_date ON public.app_notifications USING btree (user_id, created_at DESC);

create table public.security_credentials (
  id text not null,
  user_id uuid not null,
  public_key text not null,
  counter bigint not null default 0,
  created_at timestamptz not null default now(),
  constraint security_credentials_user_id_key UNIQUE (user_id),
  constraint security_credentials_pkey PRIMARY KEY (id),
  constraint security_credentials_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table public.security_challenges (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  session_id uuid not null,
  kind text not null,
  challenge text not null,
  expires_at timestamptz not null,
  constraint security_challenges_pkey PRIMARY KEY (id),
  constraint security_challenges_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint security_challenges_kind_check CHECK ((kind = ANY (ARRAY['register', 'authenticate', 'disable'])))
);

create table public.security_unlocks (
  session_id uuid not null,
  user_id uuid not null,
  verified_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint security_unlocks_pkey PRIMARY KEY (session_id),
  constraint security_unlocks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table public.security_request_budgets (
  bucket text not null,
  window_start timestamptz not null,
  requests integer not null,
  constraint security_request_budgets_pkey PRIMARY KEY (bucket)
);

create table public.security_request_leases (
  id uuid not null default gen_random_uuid(),
  subject text not null,
  expires_at timestamptz not null,
  constraint security_request_leases_pkey PRIMARY KEY (id)
);

create table public.account_transfers (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  from_account text not null check (length(trim(from_account)) between 1 and 80),
  to_account text not null check (length(trim(to_account)) between 1 and 80),
  amount numeric(18,2) not null check (amount > 0),
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint account_transfers_two_accounts check (from_account <> to_account)
);
create index account_transfers_user_date_idx on public.account_transfers (user_id, occurred_at desc);

create function public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create function public.merchant_text(p_value text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $$
  select regexp_replace(lower(trim(coalesce(p_value, ''))), '\s+', ' ', 'g')
$$;

create function public.merchant_alias_for(p_user uuid, p_description text)
 RETURNS merchant_aliases
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $$
  select a.*
  from public.merchant_aliases a
  where a.user_id = p_user
    and case a.match
      when 'exact' then public.merchant_text(p_description) = a.pattern
      when 'prefix' then
        left(public.merchant_text(p_description), length(a.pattern)) = a.pattern
      else strpos(public.merchant_text(p_description), a.pattern) > 0
    end
  order by (a.match = 'exact') desc, length(a.pattern) desc
  limit 1
$$;

create function public.vetra_is_unlocked()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
 select auth.uid() is not null and (
  not exists(select 1 from public.security_credentials where user_id=auth.uid())
  or exists(select 1 from public.security_unlocks
   where user_id=auth.uid() and session_id::text=auth.jwt()->>'session_id' and expires_at>now())
 );
$$;

create function public.apply_merchant_alias()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $$
declare
  rule public.merchant_aliases;
begin
  if new.entry_type <> 'expense' then
    return new;
  end if;
  rule := public.merchant_alias_for(new.user_id, new.description);
  if rule.id is not null then
    new.description := rule.name;
    if rule.category is not null then
      new.category := rule.category;
    end if;
  end if;
  return new;
end
$$;

create function public.categorize_expense()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $$
declare c text;
begin
 if new.entry_type='expense' and lower(trim(new.category))='outros' then
 select category into c from public.merchant_rules where user_id=new.user_id and merchant=lower(trim(new.description));
 new.category := coalesce(c,new.category);
 end if;
 return new;
end $$;

create function public.check_entry_recurring_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
begin
  if new.recurring_expense_id is not null and not exists (
    select 1 from public.recurring_expenses r
    where r.id = new.recurring_expense_id and r.user_id = new.user_id
  ) then
    raise exception 'Assinatura de outro usuário';
  end if;
  return new;
end;
$$;

create function public.installment_inherit_exclusion()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $$
begin
  if new.installment_group_id is null then
    return new;
  end if;
  if not new.excluded_from_totals and exists (
    select 1 from public.financial_entries sibling
    where sibling.user_id = new.user_id
      and sibling.account = new.account
      and sibling.installment_group_id = new.installment_group_id
      and sibling.excluded_from_totals
  ) then
    new.excluded_from_totals := true;
  end if;
  if not new.excluded_from_daily and exists (
    select 1 from public.financial_entries sibling
    where sibling.user_id = new.user_id
      and sibling.account = new.account
      and sibling.installment_group_id = new.installment_group_id
      and sibling.excluded_from_daily
  ) then
    new.excluded_from_daily := true;
  end if;
  return new;
end;
$$;

create function public.installment_share_exclusion()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $$
begin
  if pg_trigger_depth() > 1 or new.installment_group_id is null then
    return null;
  end if;
  if new.excluded_from_totals is distinct from old.excluded_from_totals
     or new.excluded_from_daily is distinct from old.excluded_from_daily then
    update public.financial_entries sibling
      set excluded_from_totals = new.excluded_from_totals,
          excluded_from_daily = new.excluded_from_daily
      where sibling.user_id = new.user_id
        and sibling.account = new.account
        and sibling.installment_group_id = new.installment_group_id
        and sibling.id <> new.id
        and (sibling.excluded_from_totals is distinct from new.excluded_from_totals
          or sibling.excluded_from_daily is distinct from new.excluded_from_daily);
  end if;
  return null;
end;
$$;

create function public.reset_piggy_bank(p_piggy_bank_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $$
declare
  removed jsonb := '{}'::jsonb;
  n integer;
begin
  -- Under RLS a vault that is not the caller's, or any vault while locked, is
  -- simply invisible. Saying so beats "reset 0 rows" on someone else's id.
  if not exists (select 1 from piggy_banks where id = p_piggy_bank_id) then
    raise exception 'Cofrinho não encontrado.' using errcode = '42501';
  end if;

  delete from balance_snapshots where piggy_bank_id = p_piggy_bank_id;
  get diagnostics n = row_count;
  removed := removed || jsonb_build_object('balance_snapshots', n);

  delete from bank_earning_credits where piggy_bank_id = p_piggy_bank_id;
  get diagnostics n = row_count;
  removed := removed || jsonb_build_object('bank_earning_credits', n);

  delete from transactions where piggy_bank_id = p_piggy_bank_id;
  get diagnostics n = row_count;
  removed := removed || jsonb_build_object('transactions', n);

  update piggy_banks set updated_at = now() where id = p_piggy_bank_id;
  return removed;
end;
$$;

create function public.save_merchant_alias(p_match text, p_pattern text, p_name text, p_category text DEFAULT NULL::text, p_apply boolean DEFAULT true, p_preview boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $$
declare
  me uuid := auth.uid();
  v_pattern text := public.merchant_text(p_pattern);
  final_name text := trim(p_name);
  final_category text := nullif(trim(coalesce(p_category, '')), '');
  changed integer := 0;
begin
  if me is null then
    raise exception 'Sessão expirada.';
  end if;
  if p_match not in ('exact', 'prefix', 'contains') then
    raise exception 'Tipo de regra inválido.';
  end if;
  if length(v_pattern) < 2 then
    raise exception 'O trecho do nome precisa de pelo menos 2 letras.';
  end if;
  if final_name = '' then
    raise exception 'Informe o nome.';
  end if;

  if p_preview then
    select count(*) into changed
    from public.financial_entries e
    where e.user_id = me
      and e.entry_type = 'expense'
      and case p_match
        when 'exact' then public.merchant_text(e.description) = v_pattern
        when 'prefix' then
          left(public.merchant_text(e.description), length(v_pattern)) = v_pattern
        else strpos(public.merchant_text(e.description), v_pattern) > 0
      end
      and (
        e.description is distinct from final_name
        or (final_category is not null and e.category is distinct from final_category)
      );
    return changed;
  end if;

  insert into public.merchant_aliases (user_id, match, pattern, name, category)
  values (me, p_match, v_pattern, final_name, final_category)
  on conflict (user_id, match, pattern)
  do update set name = excluded.name, category = excluded.category;

  -- A categoria também vira regra aprendida pelo nome novo: quem digitar o
  -- nome já certo cai na mesma categoria.
  if final_category is not null then
    insert into public.merchant_rules (user_id, merchant, category)
    values (me, lower(final_name), final_category)
    on conflict (user_id, merchant) do update set category = excluded.category;
  end if;

  if p_apply then
    update public.financial_entries e
    set description = final_name,
        category = coalesce(final_category, e.category)
    where e.user_id = me
      and e.entry_type = 'expense'
      and case p_match
        when 'exact' then public.merchant_text(e.description) = v_pattern
        when 'prefix' then
          left(public.merchant_text(e.description), length(v_pattern)) = v_pattern
        else strpos(public.merchant_text(e.description), v_pattern) > 0
      end
      and (
        e.description is distinct from final_name
        or (final_category is not null and e.category is distinct from final_category)
      );
    get diagnostics changed = row_count;
  end if;
  return changed;
end
$$;

create function public.subscription_charge_out_of_daily()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $$
begin
  if tg_op = 'INSERT' then
    if new.recurring_expense_id is not null then
      new.excluded_from_daily := true;
    end if;
  elsif old.recurring_expense_id is null and new.recurring_expense_id is not null then
    new.excluded_from_daily := true;
  elsif old.recurring_expense_id is not null and new.recurring_expense_id is null then
    new.excluded_from_daily := false;
  end if;
  return new;
end;
$$;

create function public.vetra_lock_session()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
 delete from public.security_unlocks where user_id=auth.uid() and session_id::text=auth.jwt()->>'session_id';
$$;

create function public.vetra_security_status()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
 select jsonb_build_object(
  'sessionId',auth.jwt()->>'session_id',
  'enabled',exists(select 1 from public.security_credentials where user_id=auth.uid()),
  'unlocked',public.vetra_is_unlocked(),
  'expiresAt',(select expires_at from public.security_unlocks where user_id=auth.uid() and session_id::text=auth.jwt()->>'session_id')
 );
$$;

-- Cartão de crédito: o cartão e o ciclo da fatura juntos.
create function public.save_card(p_account text, p_bank text, p_closing integer, p_due integer, p_limit numeric default null)
 returns payment_cards
 language plpgsql
 set search_path to 'public'
as $$
declare result public.payment_cards;
begin
  if auth.uid() is null then raise exception 'Entre novamente.'; end if;
  if length(trim(coalesce(p_account, ''))) not between 1 and 80 then
    raise exception 'Dê um nome ao cartão.';
  end if;
  if p_closing is null or p_closing not between 1 and 31 then
    raise exception 'O fechamento é um dia de 1 a 31.';
  end if;
  if p_due is null or p_due not between 1 and 31 then
    raise exception 'O vencimento é um dia de 1 a 31.';
  end if;
  if p_limit is not null and p_limit < 0 then
    raise exception 'O limite não pode ser negativo.';
  end if;
  insert into public.payment_cards as card (user_id, account, bank_id, kind, credit_limit)
  values (auth.uid(), trim(p_account), p_bank, 'credit', p_limit)
  on conflict (user_id, account) do update
    set bank_id = excluded.bank_id, credit_limit = excluded.credit_limit
    where card.kind = 'credit'
  returning * into result;
  if result.account is null then
    raise exception 'Já existe uma conta chamada "%".', trim(p_account);
  end if;
  insert into public.card_cycles (user_id, account, kind, due_day, closing_day, due_rolls_forward)
  values (auth.uid(), trim(p_account), 'credit', p_due, p_closing, true)
  on conflict (user_id, account) do update
    set kind = 'credit', due_day = excluded.due_day,
        closing_day = excluded.closing_day, closing_offset_days = null;
  return result;
end $$;

-- Remove a conta ou o cartão. Os lançamentos ficam no extrato, e os pagamentos
-- de fatura também: eles saíram de uma conta, e o saldo dela depende deles.
create function public.remove_account(p_account text)
 returns void
 language plpgsql
 set search_path to 'public'
as $$
begin
  if auth.uid() is null then raise exception 'Entre novamente.'; end if;
  delete from public.card_cycles where user_id = auth.uid() and account = p_account;
  delete from public.spending_room_exclusions where user_id = auth.uid() and key = p_account;
  delete from public.payment_cards where user_id = auth.uid() and account = p_account;
end $$;

-- Renomeia em todas as tabelas de uma vez, ou em nenhuma.
create function public.rename_account(p_old text, p_new text)
 returns void
 language plpgsql
 set search_path to 'public'
as $$
declare
  me uuid := auth.uid();
  old_name text := trim(p_old);
  new_name text := trim(p_new);
begin
  if me is null then raise exception 'Entre novamente.'; end if;
  if length(new_name) not between 1 and 80 then
    raise exception 'O nome tem de 1 a 80 caracteres.';
  end if;
  if old_name = new_name then return; end if;
  if exists (select 1 from payment_cards where user_id = me and account = new_name) then
    raise exception 'Já existe "%".', new_name;
  end if;
  update payment_cards set account = new_name where user_id = me and account = old_name;
  update card_cycles set account = new_name where user_id = me and account = old_name;
  update financial_entries set account = new_name where user_id = me and account = old_name;
  update recurring_expenses set account = new_name where user_id = me and account = old_name;
  update card_invoice_payments set account = new_name where user_id = me and account = old_name;
  update card_invoice_payments set paid_from = new_name where user_id = me and paid_from = old_name;
  update account_transfers set from_account = new_name where user_id = me and from_account = old_name;
  update account_transfers set to_account = new_name where user_id = me and to_account = old_name;
  update transactions set account = new_name where user_id = me and account = old_name;
  update spending_room_exclusions set key = new_name where user_id = me and key = old_name;
end $$;

create function public.create_installment_purchase(p_total_amount numeric, p_description text, p_category text, p_account text, p_occurred_at timestamptz, p_installments integer)
 returns setof financial_entries
 language plpgsql
 set search_path to 'public'
as $$
declare
  owner_id uuid := auth.uid();
  group_id uuid := gen_random_uuid();
  total_cents bigint;
  base_cents bigint;
  remainder_cents bigint;
  installment_index integer;
  installment_cents bigint;
  created public.financial_entries;
begin
  if owner_id is null then raise exception 'Não autorizado.'; end if;
  if p_total_amount is null or p_total_amount <= 0 or p_total_amount > 99999999999999.99 then
    raise exception 'Valor total inválido.';
  end if;
  if p_installments is null or p_installments < 2 or p_installments > 120 then
    raise exception 'Quantidade de parcelas inválida.';
  end if;
  if p_occurred_at is null then raise exception 'Data inválida.'; end if;
  if not exists (
    select 1
    from public.payment_cards card
    join public.card_cycles cycle
      on cycle.user_id = card.user_id and cycle.account = card.account
    where card.user_id = owner_id and card.account = trim(p_account)
      and card.kind = 'credit' and cycle.kind = 'credit'
  ) then
    raise exception 'Escolha um cartão de crédito.';
  end if;
  total_cents := round(p_total_amount * 100)::bigint;
  base_cents := total_cents / p_installments;
  remainder_cents := total_cents % p_installments;
  if base_cents = 0 then raise exception 'O valor por parcela deve ser positivo.'; end if;
  for installment_index in 1..p_installments loop
    installment_cents := base_cents + case when installment_index <= remainder_cents then 1 else 0 end;
    insert into public.financial_entries (
      user_id, entry_type, amount, description, category, account,
      occurred_at, installment_group_id, installment_number,
      installment_total, installment_purchase_total
    ) values (
      owner_id, 'expense', installment_cents::numeric / 100,
      trim(p_description), trim(p_category), trim(p_account),
      p_occurred_at + make_interval(months => installment_index - 1),
      group_id, installment_index, p_installments, round(p_total_amount, 2)
    ) returning * into created;
    return next created;
  end loop;
end $$;

-- Lembretes de vencimento: faturas em até 3 dias e assinaturas em até 1. A
-- home chama ao abrir; o event_key tem a data, então cada aviso nasce uma vez.
create function public.create_due_reminders()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  made integer := 0;
  n integer;
begin
  if me is null or not public.vetra_is_unlocked() then return 0; end if;
  insert into public.app_notifications (user_id, event_key, kind, title, body, href)
  select me, 'invoice:' || cycle.account || ':' || d.day, 'reminder',
    'Fatura ' || cycle.account,
    case d.day - today when 0 then 'Vence hoje.' when 1 then 'Vence amanhã.'
      else 'Vence em ' || (d.day - today) || ' dias, dia ' || to_char(d.day, 'DD/MM') || '.' end,
    '/faturas'
  from public.card_cycles cycle
  cross join lateral (
    select g::date as day from generate_series(today, today + 3, interval '1 day') g
    where extract(day from g) = least(
      cycle.due_day,
      extract(day from date_trunc('month', g) + interval '1 month - 1 day'))
  ) d
  where cycle.user_id = me and cycle.kind = 'credit'
    and exists (
      select 1 from public.financial_entries e
      where e.user_id = me and e.account = cycle.account
        and e.occurred_at between now() - interval '45 days' and now())
    and not exists (
      select 1 from public.card_invoice_payments p
      where p.user_id = me and p.account = cycle.account
        and p.invoice_due between d.day - 1 and d.day + 5)
  on conflict (user_id, event_key) do nothing;
  get diagnostics n = row_count; made := made + n;
  insert into public.app_notifications (user_id, event_key, kind, title, body, href)
  select me, 'subscription:' || r.id || ':' || r.next_date, 'reminder', r.merchant,
    case when r.next_date = today then 'Cobra hoje' else 'Cobra amanhã' end
      || ' em ' || r.account || ': R$ ' || replace(r.amount::text, '.', ',') || '.',
    '/assinaturas'
  from public.recurring_expenses r
  where r.user_id = me and r.active and r.paid_by_me
    and r.next_date between today and today + 1
  on conflict (user_id, event_key) do nothing;
  get diagnostics n = row_count;
  return made + n;
end $$;

-- Limite de pedidos da verificação por passkey. Só o servidor chama.
create function public.vetra_acquire_budget(p_subject text, p_scope text)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $$
declare b text; maximum integer; span interval; used integer; lease uuid;
begin
  if p_scope <> 'security' or length(p_subject) > 100 then raise exception 'Invalid budget'; end if;
  perform pg_advisory_xact_lock(hashtextextended('vetra-budget:' || p_scope || ':' || p_subject, 0));
  delete from public.security_request_leases where expires_at <= now();
  delete from public.security_request_budgets where window_start < now() - interval '2 days';
  if (select count(*) from public.security_request_leases where subject = p_scope || ':' || p_subject) >= 2 then
    return null;
  end if;
  for b, maximum, span in
    select p_scope || ':minute:' || p_subject, 10, interval '1 minute'
    union all select p_scope || ':day:' || p_subject, 200, interval '1 day'
  loop
    insert into public.security_request_budgets values (b, now(), 0) on conflict do nothing;
    update public.security_request_budgets set window_start = now(), requests = 0
      where bucket = b and window_start <= now() - span;
    select requests into used from public.security_request_budgets where bucket = b;
    if used >= maximum then return null; end if;
  end loop;
  update public.security_request_budgets set requests = requests + 1
    where bucket in (p_scope || ':minute:' || p_subject, p_scope || ':day:' || p_subject);
  insert into public.security_request_leases (subject, expires_at)
    values (p_scope || ':' || p_subject, now() + interval '60 seconds') returning id into lease;
  return lease;
end $$;

create trigger card_invoice_payments_set_updated_at BEFORE UPDATE ON public.card_invoice_payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
create trigger apply_merchant_alias BEFORE INSERT ON public.financial_entries FOR EACH ROW EXECUTE FUNCTION apply_merchant_alias();
create trigger categorize_expense BEFORE INSERT ON public.financial_entries FOR EACH ROW EXECUTE FUNCTION categorize_expense();
create trigger check_entry_recurring_owner BEFORE INSERT OR UPDATE OF recurring_expense_id ON public.financial_entries FOR EACH ROW EXECUTE FUNCTION check_entry_recurring_owner();
create trigger financial_entries_set_updated_at BEFORE UPDATE ON public.financial_entries FOR EACH ROW EXECUTE FUNCTION set_updated_at();
create trigger installment_inherit_exclusion BEFORE INSERT ON public.financial_entries FOR EACH ROW EXECUTE FUNCTION installment_inherit_exclusion();
create trigger installment_share_exclusion AFTER UPDATE OF excluded_from_totals, excluded_from_daily ON public.financial_entries FOR EACH ROW EXECUTE FUNCTION installment_share_exclusion();
create trigger subscription_charge_out_of_daily BEFORE INSERT OR UPDATE OF recurring_expense_id ON public.financial_entries FOR EACH ROW EXECUTE FUNCTION subscription_charge_out_of_daily();
create trigger payment_cards_set_updated_at BEFORE UPDATE ON public.payment_cards FOR EACH ROW EXECUTE FUNCTION set_updated_at();
create trigger piggy_banks_set_updated_at BEFORE UPDATE ON public.piggy_banks FOR EACH ROW EXECUTE FUNCTION set_updated_at();
create trigger transactions_set_updated_at BEFORE UPDATE ON public.transactions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
create trigger recurring_expenses_set_updated_at before update on public.recurring_expenses for each row execute function set_updated_at();

-- RLS: cada pessoa só com as próprias linhas, e só com o app desbloqueado.
do $$
declare t text;
begin
  foreach t in array array[
    'payment_cards', 'card_cycles', 'card_invoice_payments', 'account_transfers',
    'recurring_expenses', 'daily_allowances', 'spending_room_exclusions',
    'installment_marks', 'merchant_rules', 'merchant_aliases', 'expense_reviews',
    'user_preferences', 'financial_entries', 'piggy_banks'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_access on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy biometric_gate on public.%I as restrictive for all to authenticated using ((select public.vetra_is_unlocked())) with check ((select public.vetra_is_unlocked()))', t);
  end loop;
  -- Linhas de cofrinho: o cofrinho também tem de ser da pessoa.
  foreach t in array array['transactions', 'balance_snapshots', 'bank_earning_credits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_access on public.%1$I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id and exists (select 1 from public.piggy_banks b where b.id = %1$I.piggy_bank_id and b.user_id = (select auth.uid())))', t);
    execute format('create policy biometric_gate on public.%I as restrictive for all to authenticated using ((select public.vetra_is_unlocked())) with check ((select public.vetra_is_unlocked()))', t);
  end loop;
end $$;

-- Avisos: a pessoa lê, marca e apaga; quem cria é create_due_reminders().
alter table public.app_notifications enable row level security;
create policy owner_read on public.app_notifications for select to authenticated using ((select auth.uid()) = user_id);
create policy owner_mark on public.app_notifications for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy owner_delete on public.app_notifications for delete to authenticated using ((select auth.uid()) = user_id);
create policy biometric_gate on public.app_notifications as restrictive for all to authenticated using ((select public.vetra_is_unlocked())) with check ((select public.vetra_is_unlocked()));

-- Passkeys: só o servidor (service_role).
alter table public.security_credentials enable row level security;
alter table public.security_challenges enable row level security;
alter table public.security_unlocks enable row level security;
alter table public.security_request_budgets enable row level security;
alter table public.security_request_leases enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant select, insert, update, delete on
  public.payment_cards, public.card_cycles, public.card_invoice_payments,
  public.account_transfers, public.recurring_expenses, public.daily_allowances,
  public.spending_room_exclusions, public.installment_marks, public.merchant_rules,
  public.merchant_aliases, public.expense_reviews, public.user_preferences,
  public.financial_entries, public.piggy_banks, public.transactions,
  public.balance_snapshots, public.bank_earning_credits
to authenticated;
grant select, delete on public.app_notifications to authenticated;
grant update (read_at, archived_at) on public.app_notifications to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function
  public.vetra_is_unlocked(), public.vetra_lock_session(), public.vetra_security_status(),
  public.save_card(text, text, integer, integer, numeric), public.remove_account(text),
  public.rename_account(text, text),
  public.create_installment_purchase(numeric, text, text, text, timestamptz, integer),
  public.create_due_reminders(), public.reset_piggy_bank(uuid),
  public.save_merchant_alias(text, text, text, text, boolean, boolean),
  public.merchant_text(text), public.merchant_alias_for(uuid, text)
to authenticated;
