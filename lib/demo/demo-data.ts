import { dateFormat } from '@/lib/intl-cache';
import { buildCreditCardInvoices } from '@/lib/card-invoices';
import { RECHARGE_CATEGORY } from '@/lib/benefits';
import type { CardCycle } from '@/lib/expense-insights';
import type { FinancialEntry } from '@/lib/financial-tracker';
import type { PaymentCard } from '@/lib/payment-cards';
/* Dados inventados do modo demonstração (lib/demo/demo-client.ts): lojas
   comuns, valores com semente fixa e datas relativas a hoje. */

export const DEMO_USER_ID = '00000000-0000-4000-8000-0000000000de';

type Row = Record<string, unknown>;

/** Sorteio com semente: sempre a mesma sequência. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

const saoToday = () =>
  dateFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const addDays = (day: string, days: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const at = (day: string, time: string) => `${day}T${time}:00-03:00`;
const money = (value: number) => Math.round(value * 100) / 100;

let sequence = 0;
/** Um uuid válido e previsível; o prefixo só ajuda a ler. */
const id = (prefix: string) =>
  `${prefix.slice(0, 1)}0000000-0000-4000-8000-${(++sequence)
    .toString(16)
    .padStart(12, '0')}`;

/** Os cartões: conta, banco, ciclo e limite. */
const CARDS = [
  { account: 'Cartão Nubank', bank: 'nubank', closing: 1, due: 8, limit: 4800 },
  { account: 'Cartão Itaú', bank: 'itau', closing: 25, due: 2, limit: 3200 },
  {
    account: 'Cartão Santander',
    bank: 'santander',
    closing: 3,
    due: 10,
    limit: 2500,
  },
] as const;

/** As contas, com o saldo informado ontem à noite. */
const ACCOUNTS = [
  { account: 'Nubank', bank: 'nubank', balance: 2340.15 },
  { account: 'Itaú', bank: 'itau', balance: 812.4 },
] as const;

/** Os vales, com o saldo informado na mesma hora. */
const BENEFITS = [
  { type: 'refeicao', account: 'Caju Refeição', bank: 'caju', balance: 412.3 },
  {
    type: 'transporte',
    account: 'TOP Transporte',
    bank: 'top',
    balance: 86.4,
  },
] as const;

/** As compras do dia a dia: loja, categoria, faixa de valor, cartão. */
const MERCHANTS: [string, string, number, number, string][] = [
  ['iFood', 'Alimentação', 28, 62, 'Cartão Nubank'],
  ['Padaria Pão Dourado', 'Alimentação', 9, 26, 'Nubank'],
  ['Mercado Bom Preço', 'Alimentação', 45, 160, 'Cartão Itaú'],
  ['Café Central', 'Alimentação', 8, 19, 'Cartão Nubank'],
  ['Uber', 'Transporte', 14, 38, 'Cartão Nubank'],
  ['99', 'Transporte', 11, 29, 'Cartão Santander'],
  ['Posto Ipiranga', 'Transporte', 80, 150, 'Cartão Itaú'],
  ['Drogaria São Paulo', 'Saúde', 18, 75, 'Cartão Itaú'],
  ['Amazon', 'Compras', 39, 140, 'Cartão Santander'],
  ['Shopee', 'Compras', 22, 90, 'Cartão Santander'],
  ['Cinemark', 'Lazer', 32, 64, 'Cartão Nubank'],
  ['Barbearia do Zé', 'Serviços', 40, 55, 'Nubank'],
];

const SUBSCRIPTIONS: [string, string, number, number][] = [
  ['Netflix', 'Cartão Nubank', 44.9, 12],
  ['Spotify', 'Cartão Nubank', 21.9, 18],
  ['Academia Fit', 'Cartão Itaú', 99.9, 5],
  ['iCloud+', 'Cartão Nubank', 4.9, 22],
];

export function demoTables(): Record<string, Row[]> {
  sequence = 0;
  const today = saoToday();
  const roll = random(20261008);
  const user_id = DEMO_USER_ID;
  const stamp = at(today, '08:00');
  const base = { user_id, created_at: stamp, updated_at: stamp };

  const entries: Row[] = [];
  const entry = (
    day: string,
    time: string,
    description: string,
    category: string,
    account: string,
    amount: number,
    extra: Row = {},
  ) =>
    entries.push({
      ...base,
      id: id('e'),
      entry_type: 'expense',
      amount: money(amount).toFixed(2),
      description,
      category,
      notes: '',
      installment_group_id: null,
      installment_number: null,
      installment_total: null,
      installment_purchase_total: null,
      invoice_due_override: null,
      account,
      occurred_at: at(day, time),
      source: 'manual',
      excluded_from_totals: false,
      split_share: null,
      split_people: null,
      ...extra,
    });

  // Últimos 120 dias, de 0 a 3 gastos por dia; os últimos 12 abaixo do valor
  // do dia (dias no azul).
  for (let back = 120; back >= 0; back--) {
    const day = addDays(today, -back);
    // Hoje fica só com os dois gastos da manhã, logo abaixo.
    if (back === 0) continue;
    const calm = back <= 12;
    const count = calm
      ? Math.floor(roll() * 2) + 1
      : Math.floor(roll() * 3) + (roll() < 0.15 ? 0 : 1);
    for (let index = 0; index < count; index++) {
      const pick = MERCHANTS[Math.floor(roll() * MERCHANTS.length)];
      const [name, category, min, max, account] =
        calm && pick[3] > 70 ? MERCHANTS[0] : pick;
      const hour = String(8 + Math.floor(roll() * 13)).padStart(2, '0');
      const minute = String(Math.floor(roll() * 60)).padStart(2, '0');
      entry(
        day,
        `${hour}:${minute}`,
        name,
        category,
        account,
        min + roll() * (max - min),
      );
    }
  }
  // Hoje, na ordem do dia.
  entry(today, '08:12', 'Padaria Pão Dourado', 'Alimentação', 'Nubank', 18.9);
  entry(today, '12:37', 'iFood', 'Alimentação', 'Cartão Nubank', 34.5);

  // As assinaturas, todo mês no dia de cobrança.
  for (let month = 0; month < 4; month++)
    for (const [name, account, amount, day] of SUBSCRIPTIONS) {
      const date = new Date(`${today}T12:00:00Z`);
      date.setUTCMonth(date.getUTCMonth() - month, day);
      const when = date.toISOString().slice(0, 10);
      if (when <= today)
        entry(when, '06:00', name, 'Assinaturas', account, amount);
    }

  // Compras parceladas: um notebook em 10x e um tênis em 3x.
  const installments = (
    name: string,
    category: string,
    account: string,
    total: number,
    parts: number,
    firstDay: string,
  ) => {
    const group = id('a');
    for (let part = 1; part <= parts; part++) {
      const date = new Date(`${firstDay}T12:00:00Z`);
      date.setUTCMonth(date.getUTCMonth() + part - 1);
      // Só as parcelas que já caíram: as futuras encheriam o topo do extrato.
      if (date.toISOString().slice(0, 10) > today) break;
      entry(
        date.toISOString().slice(0, 10),
        '15:20',
        name,
        category,
        account,
        total / parts,
        {
          installment_group_id: group,
          installment_number: part,
          installment_total: parts,
          installment_purchase_total: total.toFixed(2),
        },
      );
    }
  };
  installments(
    'Notebook Dell',
    'Compras',
    'Cartão Nubank',
    3499,
    10,
    addDays(today, -68),
  );
  installments(
    'Tênis Nike',
    'Compras',
    'Cartão Santander',
    459.9,
    3,
    addDays(today, -40),
  );

  // O salário, todo 5º dia do mês.
  for (let month = 0; month < 5; month++) {
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() - month, 5);
    const when = date.toISOString().slice(0, 10);
    if (when > today) continue;
    entries.push({
      ...base,
      id: id('b'),
      entry_type: 'income',
      amount: '6200.00',
      description: 'Salário',
      category: 'Salário',
      notes: '',
      account: 'Itaú',
      occurred_at: at(when, '09:00'),
      source: 'manual',
      excluded_from_totals: false,
      installment_group_id: null,
      installment_number: null,
      installment_total: null,
    });
  }

  // Os vales: um depósito por mês e o que saiu deles neste ciclo.
  for (const back of [38, 8])
    for (const [account, amount] of [
      ['Caju Refeição', 660],
      ['TOP Transporte', 180],
    ] as const)
      entry(
        addDays(today, -back),
        '07:00',
        'Recarga',
        RECHARGE_CATEGORY,
        account,
        amount,
        { entry_type: 'income', excluded_from_totals: true },
      );
  for (const [back, name, category, account, amount] of [
    [7, 'Restaurante da Praça', 'Alimentação', 'Caju Refeição', 32.9],
    [6, 'Metrô', 'Transporte', 'TOP Transporte', 10.8],
    [5, 'Cantina Central', 'Alimentação', 'Caju Refeição', 28.5],
    [3, 'Restaurante da Praça', 'Alimentação', 'Caju Refeição', 34.9],
    [2, 'Metrô', 'Transporte', 'TOP Transporte', 10.8],
  ] as const)
    entry(addDays(today, -back), '12:20', name, category, account, amount);

  // O valor do dia de cada dia (o "Hoje você pode").
  const allowances: Row[] = [];
  for (let back = 120; back >= 0; back--)
    allowances.push({
      ...base,
      id: id('a'),
      day: addDays(today, -back),
      allowance: (118 + Math.round(roll() * 28)).toFixed(2),
    });

  const piggy = (
    bank: 'Nubank' | 'Mercado Pago',
    name: string,
    deposits: [number, number][],
  ) => {
    const bankId = id('b');
    const transactions = deposits.map(([back, amount]) => ({
      ...base,
      id: id('c'),
      piggy_bank_id: bankId,
      kind: 'deposit',
      amount: amount.toFixed(2),
      occurred_at: at(addDays(today, -back), '10:00'),
      note: null,
    }));
    return {
      bank: {
        ...base,
        id: bankId,
        bank,
        name,
        product: bank === 'Nubank' ? 'Caixinha' : 'Cofrinho',
        cdi_percentage: bank === 'Nubank' ? 115 : 120,
        tax_rule: 'Regressivo',
        iof_rule:
          bank === 'Nubank'
            ? 'Regressivo até o 29º dia; zero a partir do 30º'
            : 'Isento desde o primeiro dia',
        iof_exempt: bank !== 'Nubank',
        accrues_on_deposit_day: false,
        rate_limit: bank === 'Nubank' ? 5000 : 10000,
        excess_rate: 100,
        policy_version: 'manual',
        policy_started_at: null,
        policy_ends_at: null,
        archived_at: null,
      },
      transactions,
    };
  };
  const vaults = [
    piggy('Nubank', 'Reserva', [
      [210, 2500],
      [150, 1800],
      [95, 1500],
      [40, 1200],
      [12, 900],
    ]),
    piggy('Nubank', 'Viagem', [
      [130, 800],
      [70, 600],
      [25, 500],
    ]),
  ];

  const payment_cards: Row[] = [
    ...[...ACCOUNTS, ...BENEFITS].map((item) => ({
      ...base,
      benefit: 'type' in item ? item.type : null,
      account: item.account,
      bank_id: item.bank,
      kind: 'account',
      credit_limit: null,
      opening_balance: item.balance.toFixed(2),
      opening_at: at(addDays(today, -1), '23:00'),
      show_in_invoices: false,
    })),
    ...CARDS.map((card) => ({
      ...base,
      account: card.account,
      bank_id: card.bank,
      kind: 'credit',
      credit_limit: card.limit.toFixed(2),
      opening_balance: null,
      opening_at: null,
      show_in_invoices: true,
    })),
  ];
  const card_cycles: Row[] = CARDS.map((card) => ({
    ...base,
    id: id('e'),
    account: card.account,
    kind: 'credit',
    closing_day: card.closing,
    due_day: card.due,
    closing_offset_days: null,
    due_rolls_forward: true,
  }));
  // As faturas que já venceram, pagas no dia pela conta do Itaú.
  const card_invoice_payments: Row[] = buildCreditCardInvoices(
    entries as unknown as FinancialEntry[],
    payment_cards.filter(
      (card) => card.kind === 'credit',
    ) as unknown as PaymentCard[],
    card_cycles as unknown as CardCycle[],
    undefined,
    [],
    [],
    [],
  ).flatMap(({ card, invoices }) =>
    invoices
      .filter((invoice) => invoice.due < today && Number(invoice.balance) > 0)
      .map((invoice) => ({
        ...base,
        id: id('c'),
        account: card.account,
        invoice_due: invoice.due,
        amount: Number(invoice.balance).toFixed(2),
        paid_at: at(invoice.due, '09:00'),
        paid_from: 'Itaú',
        notes: null,
      })),
  );

  return {
    financial_entries: entries,
    payment_cards,
    card_cycles,
    card_invoice_payments,
    account_transfers: [],
    daily_allowances: allowances,
    recurring_expenses: SUBSCRIPTIONS.map(
      ([merchant, account, amount, day]) => {
        const next = new Date(`${today}T12:00:00Z`);
        next.setUTCDate(day);
        if (next.toISOString().slice(0, 10) < today)
          next.setUTCMonth(next.getUTCMonth() + 1);
        return {
          ...base,
          id: id('f'),
          merchant,
          account,
          amount: amount.toFixed(2),
          next_date: next.toISOString().slice(0, 10),
          billing_day: day,
          active: true,
          paid_by_me: true,
          frequency: 'monthly',
          category: 'Assinaturas',
          notes: null,
        };
      },
    ),
    piggy_banks: vaults.map((vault) => vault.bank),
    transactions: vaults.flatMap((vault) => vault.transactions),
    balance_snapshots: [],
    bank_earning_credits: [],
    app_notifications: [],
    expense_reviews: [],
    installment_marks: [],
    user_preferences: [],
    spending_room_exclusions: [],
    merchant_rules: [],
    custom_categories: [],
    merchant_aliases: [
      {
        id: id('ma'),
        user_id,
        match: 'contains',
        pattern: 'ifood',
        name: 'iFood',
        category: 'Alimentação',
        created_at: at(addDays(today, -40), '10:00'),
      },
      {
        id: id('ma'),
        user_id,
        match: 'prefix',
        pattern: 'uber',
        name: 'Uber',
        category: 'Transporte',
        created_at: at(addDays(today, -39), '10:00'),
      },
      {
        id: id('ma'),
        user_id,
        match: 'contains',
        pattern: 'padaria pao dourado',
        name: 'Padaria Pão Dourado',
        category: 'Alimentação',
        created_at: at(addDays(today, -38), '10:00'),
      },
      {
        id: id('ma'),
        user_id,
        match: 'contains',
        pattern: 'netflix',
        name: 'Netflix',
        category: 'Assinaturas',
        created_at: at(addDays(today, -37), '10:00'),
      },
      {
        id: id('ma'),
        user_id,
        match: 'prefix',
        pattern: 'mercado bom',
        name: 'Mercado Bom Preço',
        category: 'Alimentação',
        created_at: at(addDays(today, -36), '10:00'),
      },
      {
        id: id('ma'),
        user_id,
        match: 'contains',
        pattern: 'posto ipiranga',
        name: 'Posto Ipiranga',
        category: 'Transporte',
        created_at: at(addDays(today, -35), '10:00'),
      },
      {
        id: id('ma'),
        user_id,
        match: 'contains',
        pattern: 'drogaria',
        name: 'Drogaria São Paulo',
        category: 'Saúde',
        created_at: at(addDays(today, -34), '10:00'),
      },
      {
        id: id('ma'),
        user_id,
        match: 'exact',
        pattern: 'academia fit',
        name: 'Academia Fit',
        category: null,
        created_at: at(addDays(today, -33), '10:00'),
      },
      {
        id: id('ma'),
        user_id,
        match: 'contains',
        pattern: 'spotify',
        name: 'Spotify',
        category: 'Assinaturas',
        created_at: at(addDays(today, -32), '10:00'),
      },
    ],
  };
}
