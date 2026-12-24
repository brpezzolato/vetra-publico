import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

/* A migração inteira num Postgres de verdade (PGlite), com um auth de
   mentira: as regras de acesso valem dinheiro, então são testadas. */

const ANA = '00000000-0000-4000-8000-00000000000a';
const BIA = '00000000-0000-4000-8000-00000000000b';
let db: PGlite;

const as = async (user: string | null, session = 's') => {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [
    JSON.stringify(user ? { sub: user, session_id: session } : {}),
  ]);
  await db.exec(user ? 'set role authenticated' : 'set role anon');
};
const rows = async (sql: string, args: unknown[] = []) =>
  (await db.query<Record<string, unknown>>(sql, args)).rows;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text);
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    insert into auth.users values ('${ANA}', 'ana@teste'), ('${BIA}', 'bia@teste');`);
  await db.exec(readFileSync('supabase/migrations/0001_vetra.sql', 'utf8'));
  // Duas vezes: a segunda migração pode ser repetida sem erro.
  const benefits = readFileSync(
    'supabase/migrations/0002_beneficios.sql',
    'utf8',
  );
  await db.exec(benefits);
  await db.exec(benefits);
  const clear = readFileSync(
    'supabase/migrations/0003_limpar_dados.sql',
    'utf8',
  );
  await db.exec(clear);
  await db.exec(clear);
  const daily = readFileSync(
    'supabase/migrations/0004_beneficio_no_valor_do_dia.sql',
    'utf8',
  );
  await db.exec(daily);
  await db.exec(daily);
  const nickname = readFileSync(
    'supabase/migrations/0005_apelido_dos_cartoes.sql',
    'utf8',
  );
  await db.exec(nickname);
  await db.exec(nickname);
  const categories = readFileSync(
    'supabase/migrations/0006_categorias_criadas.sql',
    'utf8',
  );
  await db.exec(categories);
  await db.exec(categories);
  await as(ANA);
  await db.exec(`
    select save_card('Nubank', 'nubank', 1, 8, 5000);
    insert into payment_cards(user_id, account, bank_id, kind, opening_balance, opening_at)
      values ('${ANA}', 'Conta Inter', 'inter', 'account', 100, now());
    insert into financial_entries(user_id, entry_type, amount, description, account, occurred_at)
      values ('${ANA}', 'expense', 10, 'Padaria', 'Conta Inter', now());
    insert into piggy_banks(id, user_id, bank, name, product, cdi_percentage, iof_rule, policy_version)
      values ('00000000-0000-4000-8000-0000000000c1', '${ANA}', 'Inter', 'Reserva', 'Cofrinho', 100, 'x', 'manual');`);
}, 60_000);

describe('banco de dados', () => {
  it('toda tabela tem RLS ligado', async () => {
    await db.exec('reset role');
    expect(
      await rows(
        `select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and relkind = 'r' and not relrowsecurity`,
      ),
    ).toEqual([]);
  });

  it('benefício é sempre conta, de tipo conhecido', async () => {
    await as(ANA);
    const add = (kind: string, benefit: string) =>
      rows(
        `insert into payment_cards(user_id, account, bank_id, kind, benefit, opening_balance, opening_at)
         values ($1, $2, 'caju', $3, $4, $5, $6) returning benefit`,
        [
          ANA,
          `Caju ${kind} ${benefit}`,
          kind,
          benefit,
          kind === 'account' ? 100 : null,
          kind === 'account' ? new Date().toISOString() : null,
        ],
      );
    expect(await add('account', 'refeicao')).toEqual([{ benefit: 'refeicao' }]);
    await expect(add('credit', 'refeicao')).rejects.toThrow(/benefit_check/);
    await expect(add('account', 'qualquer')).rejects.toThrow(/benefit_check/);
    await rows('delete from payment_cards where benefit is not null');
  });

  it('quem não entrou não lê nada', async () => {
    await as(null);
    await expect(rows('select * from financial_entries')).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      rows('select rename_account($1, $2)', ['a', 'b']),
    ).rejects.toThrow(/permission denied/);
  });

  it('uma pessoa não vê, não muda e não grava nada da outra', async () => {
    await db.exec('reset role');
    const tables = (
      await rows(
        `select c.relname t from pg_class c join pg_namespace n on n.oid = c.relnamespace
         join pg_attribute a on a.attrelid = c.oid and a.attname = 'user_id'
         where n.nspname = 'public' and relkind = 'r' and relname not like 'security_%'`,
      )
    ).map((row) => row.t as string);
    expect(tables.length).toBeGreaterThan(15);
    await as(BIA);
    for (const table of tables)
      expect(await rows(`select * from ${table}`), table).toEqual([]);
    await db.exec(
      `update financial_entries set amount = 1; delete from payment_cards;`,
    );
    await expect(
      rows(
        `insert into financial_entries(user_id, entry_type, amount, description, account, occurred_at)
         values ($1, 'expense', 1, 'x', 'y', now())`,
        [ANA],
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      rows(
        `insert into transactions(user_id, piggy_bank_id, kind, amount, occurred_at)
         values ($1, '00000000-0000-4000-8000-0000000000c1', 'deposit', 1, now())`,
        [BIA],
      ),
    ).rejects.toThrow(/row-level security/);
    await as(ANA);
    expect(await rows('select amount from financial_entries')).toEqual([
      { amount: '10.00' },
    ]);
    expect(await rows('select 1 from payment_cards')).toHaveLength(2);
  });

  it('ninguém lê as chaves de segurança pelo navegador', async () => {
    await as(ANA);
    await expect(rows('select * from security_credentials')).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      rows(`select vetra_acquire_budget('x', 'security')`),
    ).rejects.toThrow(/permission denied/);
  });

  it('com biometria ligada, a sessão travada não lê nada', async () => {
    await db.exec('reset role');
    await db.exec(
      `insert into security_credentials(id, user_id, public_key) values ('k', '${ANA}', 'k')`,
    );
    await as(ANA);
    expect(await rows('select 1 from financial_entries')).toEqual([]);
    await db.exec('reset role');
    await db.exec('delete from security_credentials');
    await as(ANA);
    expect(await rows('select 1 from financial_entries')).toHaveLength(1);
  });

  it('parcela em qualquer cartão de crédito, sem perder centavo', async () => {
    await as(ANA);
    const made = await rows(
      `select amount from create_installment_purchase(100, 'Tênis', 'Compras', 'Nubank', now(), 3)`,
    );
    expect(made.map((row) => row.amount)).toEqual(['33.34', '33.33', '33.33']);
    await expect(
      rows(
        `select * from create_installment_purchase(100, 'x', 'Compras', 'Conta Inter', now(), 3)`,
      ),
    ).rejects.toThrow(/cartão de crédito/);
  });

  it('cartão não toma o nome de uma conta', async () => {
    await as(ANA);
    await expect(
      rows(`select save_card('Conta Inter', 'inter', 1, 8, null)`),
    ).rejects.toThrow(/Já existe/);
  });

  it('apelido: de 1 a 40 letras, sem espaço nas pontas, e segue o cartão', async () => {
    await as(ANA);
    for (const bad of ['', ' Meu', 'a'.repeat(41)])
      await expect(
        rows(
          `update payment_cards set nickname = $1 where account = 'Nubank'`,
          [bad],
        ),
      ).rejects.toThrow(/nickname/);
    await db.exec(
      `update payment_cards set nickname = 'Do dia a dia' where account = 'Nubank';
       select save_card('Nubank', 'nubank', 1, 8, 5000);`,
    );
    expect(
      await rows(`select nickname from payment_cards where account = 'Nubank'`),
    ).toEqual([{ nickname: 'Do dia a dia' }]);
  });

  it('categoria criada: sem repetir, e só da própria pessoa', async () => {
    await db.exec('begin');
    await as(ANA);
    await db.exec(`insert into custom_categories(name) values ('Viagem')`);
    await as(BIA);
    expect(await rows('select name from custom_categories')).toEqual([]);
    await db.exec(`insert into custom_categories(name) values ('Viagem')`);
    await rows(`delete from custom_categories`);
    await as(ANA);
    expect(await rows('select name from custom_categories')).toEqual([
      { name: 'Viagem' },
    ]);
    await expect(
      rows(`insert into custom_categories(name) values ('viagem')`),
    ).rejects.toThrow(/custom_categories_user_name/);
    await db.exec('rollback');
  });

  it('renomear leva tudo junto', async () => {
    await as(ANA);
    await db.exec(`
      insert into card_invoice_payments(user_id, account, invoice_due, amount, paid_at, paid_from)
        values ('${ANA}', 'Nubank', '2026-12-08', 5, now(), 'Conta Inter');
      insert into account_transfers(user_id, from_account, to_account, amount, occurred_at)
        values ('${ANA}', 'Conta Inter', 'Dinheiro', 5, now());
      select rename_account('Conta Inter', 'Inter');
      select rename_account('Nubank', 'Roxinho');`);
    expect(
      await rows('select account, paid_from from card_invoice_payments'),
    ).toEqual([{ account: 'Roxinho', paid_from: 'Inter' }]);
    expect(await rows('select from_account from account_transfers')).toEqual([
      { from_account: 'Inter' },
    ]);
    expect(
      await rows(
        `select distinct account from financial_entries order by account`,
      ),
    ).toEqual([{ account: 'Inter' }, { account: 'Roxinho' }]);
  });

  it('lembra da assinatura de amanhã uma vez só', async () => {
    await as(ANA);
    await db.exec(`insert into recurring_expenses(user_id, merchant, account, amount, next_date, billing_day)
      values ('${ANA}', 'Netflix', 'Roxinho', 44.9, (now() at time zone 'America/Sao_Paulo')::date + 1, 1)`);
    await rows('select create_due_reminders()');
    await rows('select create_due_reminders()');
    expect(
      await rows(`select body from app_notifications where title = 'Netflix'`),
    ).toEqual([{ body: 'Cobra amanhã em Roxinho: R$ 44,90.' }]);
  });

  it('limpar os dados apaga tudo da pessoa, só dela, e mantém o login', async () => {
    await as(null);
    await expect(rows('select clear_my_data()')).rejects.toThrow(
      /permission denied/,
    );
    // Travada, recusa em vez de fingir que apagou.
    await db.exec('reset role');
    await db.exec(
      `insert into security_credentials(id, user_id, public_key) values ('k', '${ANA}', 'k')`,
    );
    await as(ANA);
    await expect(rows('select clear_my_data()')).rejects.toThrow(/Desbloqueie/);
    await db.exec('reset role');
    await db.exec('delete from security_credentials');
    // Desfeito no fim: o próximo teste precisa dos dados da Ana.
    await db.exec('begin');
    await as(BIA);
    await db.exec(`select save_card('Itaú', 'itau', 1, 8, 1000);
      insert into financial_entries(user_id, entry_type, amount, description, account, occurred_at)
        values ('${BIA}', 'expense', 7, 'Feira', 'Itaú', now());`);
    await as(ANA);
    await db.exec(`
      insert into user_preferences(key, value) values ('calendar', '{}');
      insert into expense_reviews(user_id, pair_key) values ('${ANA}', 'par');
      insert into custom_categories(name) values ('Viagem');
      insert into merchant_rules(user_id, merchant, category) values ('${ANA}', 'feira', 'Mercado');`);
    await rows('select clear_my_data()');
    await db.exec('reset role');
    // A lista vem do banco: tabela nova esquecida na função quebra aqui.
    const source = (
      await rows(
        `select prosrc from pg_proc where oid = 'public.clear_my_data()'::regprocedure`,
      )
    )[0].prosrc as string;
    const tables = (
      await rows(
        `select c.relname t from pg_class c join pg_namespace n on n.oid = c.relnamespace
         join pg_attribute a on a.attrelid = c.oid and a.attname = 'user_id'
         where n.nspname = 'public' and relkind = 'r' and relname not like 'security_%'`,
      )
    ).map((row) => row.t as string);
    for (const table of tables) {
      expect(source, table).toContain(`delete from ${table} where`);
      expect(
        await rows(`select 1 from ${table} where user_id = $1`, [ANA]),
        table,
      ).toEqual([]);
    }
    expect(
      await rows('select 1 from auth.users where id = $1', [ANA]),
    ).toHaveLength(1);
    expect(
      await rows('select 1 from financial_entries where user_id = $1', [BIA]),
    ).toHaveLength(1);
    expect(
      await rows('select 1 from payment_cards where user_id = $1', [BIA]),
    ).toHaveLength(1);
    await db.exec('rollback');
  });

  it('apagar a conta apaga todos os dados dela', async () => {
    await db.exec('reset role');
    await db.exec(`delete from auth.users where id = '${ANA}'`);
    for (const table of [
      'financial_entries',
      'payment_cards',
      'piggy_banks',
      'card_cycles',
      'account_transfers',
      'app_notifications',
    ])
      expect(await rows(`select 1 from ${table}`), table).toEqual([]);
  });
});
