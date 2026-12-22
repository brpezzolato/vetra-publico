import { describe, expect, it } from 'vitest';
import { noticeTarget } from './notifications';

describe('para onde o toque no aviso leva', () => {
  const id = '3f1c2a4e-9b7d-4c1e-8a2b-0d9e8f7a6b5c';

  it('a compra abre o detalhe dela em Lançamentos', () => {
    expect(
      noticeTarget({
        href: '/financeiro',
        event_key: `financial_entries:${id}`,
      }),
    ).toBe(`/financeiro?lancamento=${id}`);
  });

  it('o lembrete vai à tela dele', () => {
    expect(
      noticeTarget({
        href: '/faturas',
        event_key: 'invoice:Nubank:2026-12-06',
      }),
    ).toBe('/faturas');
    expect(
      noticeTarget({
        href: '/assinaturas',
        event_key: `subscription:${id}:2026-12-06`,
      }),
    ).toBe('/assinaturas');
  });

  it('destino fora da lista não abre nada', () => {
    expect(noticeTarget({ href: 'https://exemplo.com' })).toBeNull();
    expect(
      noticeTarget({ href: '/x', event_key: 'financial_entries:nao-e-id' }),
    ).toBeNull();
  });
});
