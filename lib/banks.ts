/**
 * O acervo de bancos do Vetra: os 20 que a pessoa escolhe ao cadastrar conta,
 * cartão ou cofrinho. O logo de cada um é `public/bancos/<id>.png` (origem em
 * public/bancos/SOURCES.md). `search` são outros nomes pelos quais a pessoa
 * procura; `match` reconhece o banco pelo nome dado ao cartão.
 *
 * Banco novo: uma linha aqui, o logo na pasta e o id na migração
 * (`bank_id_is_known`).
 */
export const BANKS = [
  {
    id: 'nubank',
    name: 'Nubank',
    color: '#820ad1',
    search: 'nu roxinho',
    match: /\bnubank\b|\bnu\b/,
  },
  {
    id: 'itau',
    name: 'Itaú',
    color: '#ec7000',
    search: 'itau unibanco personnalite',
    match: /\bitau(card)?\b/,
  },
  {
    id: 'bradesco',
    name: 'Bradesco',
    color: '#cc092f',
    search: 'bradesco prime',
    match: /\bbradesco\b/,
  },
  {
    id: 'caixa',
    name: 'Caixa',
    color: '#005ca9',
    search: 'caixa economica federal cef tem',
    match: /\bcaixa\b/,
  },
  {
    id: 'banco-do-brasil',
    name: 'Banco do Brasil',
    color: '#f9d600',
    search: 'bb',
    match: /\bbanco do brasil\b|\bbb\b/,
  },
  {
    id: 'santander',
    name: 'Santander',
    color: '#ec0000',
    search: 'santander select',
    match: /\bsantander\b/,
  },
  {
    id: 'inter',
    name: 'Inter',
    color: '#ff7a00',
    search: 'banco inter',
    match: /\binter\b/,
  },
  {
    id: 'c6',
    name: 'C6 Bank',
    color: '#8a8a8a',
    search: 'c6 carbon',
    match: /\bc6\b/,
  },
  {
    id: 'btg',
    name: 'BTG Pactual',
    color: '#195ab4',
    search: 'btg banking',
    match: /\bbtg\b/,
  },
  {
    id: 'picpay',
    name: 'PicPay',
    color: '#21c25e',
    search: 'pic pay',
    match: /\bpic\s?pay\b/,
  },
  {
    id: 'mercado-pago',
    name: 'Mercado Pago',
    color: '#00b1ea',
    search: 'mercado livre meli mp',
    match: /\bmercado\s?pago\b/,
  },
  {
    id: 'pagbank',
    name: 'PagBank',
    color: '#1bb99a',
    search: 'pagseguro uol',
    match: /\bpag\s?(bank|seguro)\b/,
  },
  {
    id: 'neon',
    name: 'Neon',
    color: '#00c8ff',
    search: 'banco neon',
    match: /\bneon\b/,
  },
  {
    id: 'sicoob',
    name: 'Sicoob',
    color: '#00a091',
    search: 'cooperativa',
    match: /\bsicoob\b/,
  },
  {
    id: 'sicredi',
    name: 'Sicredi',
    color: '#3fa110',
    search: 'cooperativa',
    match: /\bsicredi\b/,
  },
  {
    id: 'pan',
    name: 'Banco Pan',
    color: '#00bbe7',
    search: 'panamericano',
    match: /\b(banco )?pan\b/,
  },
  {
    id: 'xp',
    name: 'XP',
    color: '#a88b4a',
    search: 'xp investimentos',
    match: /\bxp\b/,
  },
  {
    id: 'safra',
    name: 'Safra',
    color: '#2c3e8f',
    search: 'banco safra agzero',
    match: /\bsafra\b/,
  },
  {
    id: 'banrisul',
    name: 'Banrisul',
    color: '#0078d2',
    search: 'rio grande do sul',
    match: /\bbanrisul\b/,
  },
  {
    id: 'bmg',
    name: 'BMG',
    color: '#fa6300',
    search: 'banco bmg',
    match: /\bbmg\b/,
  },
] as const;

export type KnownBankId = (typeof BANKS)[number]['id'];
/** `other`: banco fora do acervo, carteira, vale ou dinheiro vivo. */
export type BankId = KnownBankId | 'other';
export type Bank = (typeof BANKS)[number];

export const OTHER_BANK_NAME = 'Outro';

const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export const bankById = (id: string | null | undefined): Bank | null =>
  BANKS.find((bank) => bank.id === id) ?? null;

export const isBankId = (id: string): id is BankId =>
  id === 'other' || bankById(id) !== null;

export const bankName = (id: string | null | undefined) =>
  bankById(id)?.name ?? OTHER_BANK_NAME;

export const bankLogoOf = (id: string | null | undefined): string | null =>
  bankById(id) ? `/bancos/${id}.png` : null;

/** O banco pelo nome de um cartão ou conta; bandeira não é banco. */
export const suggestedBank = (text: string): BankId =>
  BANKS.find((bank) => bank.match.test(plain(text)))?.id ?? 'other';

/** Procura sem acento, no nome e nos apelidos. */
export function searchBanks(query: string): readonly Bank[] {
  const wanted = plain(query);
  if (!wanted) return BANKS;
  return BANKS.filter((bank) =>
    `${plain(bank.name)} ${bank.search}`.includes(wanted),
  );
}

/** Logos escuros, que somem no tema escuro e têm versão clara. */
const DARK_LOGOS = ['btg', 'c6', 'caixa', 'pan', 'safra', 'xp'];

/** A versão clara de um logo do acervo; `null` se ele serve nos dois temas. */
export const darkBankLogo = (src: string): string | null =>
  DARK_LOGOS.some((id) => src === `/bancos/${id}.png`)
    ? src.replace('.png', '-claro.png')
    : null;
