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

/**
 * Empresas de benefício (lib/benefits.ts). Logo em `public/beneficios/<id>.png`
 * (origem em SOURCES.md) e id na migração, como nos bancos.
 */
export const BENEFIT_BRANDS = [
  { id: 'caju', name: 'Caju', color: '#e80537', search: '' },
  {
    id: 'ifood-beneficios',
    name: 'iFood Benefícios',
    color: '#ea1d2c',
    search: 'ifood',
  },
  { id: 'flash', name: 'Flash', color: '#fe2b8f', search: '' },
  { id: 'pluxee', name: 'Pluxee', color: '#26de70', search: 'sodexo' },
  { id: 'alelo', name: 'Alelo', color: '#00785a', search: '' },
  {
    id: 'ticket',
    name: 'Ticket',
    color: '#f72717',
    search: 'edenred restaurante',
  },
  { id: 'vr', name: 'VR', color: '#00be28', search: 'vale refeicao' },
  { id: 'swile', name: 'Swile', color: '#8a8a8a', search: 'vee' },
  {
    id: 'up-brasil',
    name: 'Up Brasil',
    color: '#f89f12',
    search: 'planvale policard',
  },
  {
    id: 'green-card',
    name: 'Green',
    color: '#2ad83a',
    search: 'green card greencard',
  },
  { id: 'verocard', name: 'Verocard', color: '#f0283c', search: 'verocheque' },
  { id: 'biz', name: 'Biz', color: '#f15a29', search: '' },
  { id: 'yuo', name: 'Yuo', color: '#f2902e', search: 'nutricash' },
  { id: 'valecard', name: 'ValeCard', color: '#e4032e', search: 'trivale' },
  { id: 'le-card', name: 'Le Card', color: '#f8bd32', search: 'lecard' },
  {
    id: 'top',
    name: 'TOP',
    color: '#1f808b',
    search: 'autopass metro trem sao paulo transporte',
  },
  {
    id: 'riocard',
    name: 'Riocard Mais',
    color: '#0083d3',
    search: 'rio transporte',
  },
  { id: 'jae', name: 'Jaé', color: '#ffc72c', search: 'rio transporte' },
] as const;

export type KnownBankId = (typeof BANKS)[number]['id'];
/** `other`: banco fora do acervo, benefício fora do acervo ou dinheiro vivo. */
export type BankId =
  | KnownBankId
  | (typeof BENEFIT_BRANDS)[number]['id']
  | 'other';
export type Bank = (typeof BANKS)[number];
type Brand = Bank | (typeof BENEFIT_BRANDS)[number];

export const OTHER_BANK_NAME = 'Outro';

const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Banco ou empresa de benefício. */
export const bankById = (id: string | null | undefined): Brand | null =>
  [...BANKS, ...BENEFIT_BRANDS].find((brand) => brand.id === id) ?? null;

export const isBankId = (id: string): id is BankId =>
  id === 'other' || bankById(id) !== null;

export const bankName = (id: string | null | undefined) =>
  bankById(id)?.name ?? OTHER_BANK_NAME;

export const bankLogoOf = (id: string | null | undefined): string | null =>
  BENEFIT_BRANDS.some((brand) => brand.id === id)
    ? `/beneficios/${id}.png`
    : bankById(id)
      ? `/bancos/${id}.png`
      : null;

/** O banco pelo nome de um cartão ou conta; bandeira não é banco. */
export const suggestedBank = (text: string): BankId =>
  BANKS.find((bank) => bank.match.test(plain(text)))?.id ?? 'other';

/** Procura sem acento, no nome e nos apelidos. */
function search<T extends Brand>(brands: readonly T[], query: string) {
  const wanted = plain(query);
  return brands.filter((brand) =>
    `${plain(brand.name)} ${brand.search}`.includes(wanted),
  );
}
export const searchBanks = (query: string) => search<Bank>(BANKS, query);
export const searchBenefitBrands = (query: string) =>
  search<(typeof BENEFIT_BRANDS)[number]>(BENEFIT_BRANDS, query);

/** Logos escuros, que somem no tema escuro e têm versão clara. */
const DARK_LOGOS = ['btg', 'c6', 'caixa', 'pan', 'safra', 'xp'];

/** A versão clara de um logo do acervo; `null` se ele serve nos dois temas. */
export const darkBankLogo = (src: string): string | null =>
  DARK_LOGOS.some((id) => src === `/bancos/${id}.png`)
    ? src.replace('.png', '-claro.png')
    : null;
