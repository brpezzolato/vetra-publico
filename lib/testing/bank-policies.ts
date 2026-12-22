/**
 * Regras reais de três cofrinhos, usadas só nos testes do motor de rendimento:
 * são os produtos com extratos conferidos ao centavo.
 */
const POLICIES = {
  Nubank: {
    product: 'Caixinha Turbo',
    cdi: 115,
    limit: 5000,
    excess: 100,
    taxRule: 'Regressivo' as const,
    iofRule: 'Regressivo até o 29º dia; zero a partir do 30º',
    iofExempt: false,
    accruesOnDepositDay: false,
    version: 'NUB-TURBO-115',
  },
  'Mercado Pago': {
    product: 'Cofrinho Meli+',
    cdi: 120,
    limit: 10000,
    excess: 100,
    taxRule: 'Regressivo' as const,
    iofRule: 'Isento desde o primeiro dia',
    iofExempt: true,
    accruesOnDepositDay: false,
    version: 'MP-MELI-120-2026-08',
  },
  Itaú: {
    product: 'Cofrinho',
    cdi: 100,
    limit: null,
    excess: 100,
    taxRule: 'Regressivo' as const,
    iofRule: 'Regressivo até o 29º dia; zero a partir do 30º',
    iofExempt: false,
    accruesOnDepositDay: false,
    version: 'ITAU-COFRINHO-100',
  },
};

export const bankPolicy = (bank: string) =>
  POLICIES[bank as keyof typeof POLICIES];
