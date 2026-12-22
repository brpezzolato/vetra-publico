import { describe, expect, it } from 'vitest';
import { firstName } from './first-name';

describe('firstName', () => {
  it('usa o primeiro nome do perfil', () => {
    expect(firstName({ user_metadata: { full_name: 'ana souza' } })).toBe(
      'Ana',
    );
  });
  it('respeita o nome escrito com hífen, apóstrofo ou número', () => {
    const name = (full_name: string) =>
      firstName({ email: 'ana@example.com', user_metadata: { full_name } });
    expect(name('ana-Clara Souza')).toBe('Ana-Clara');
    expect(name("d'Ávila")).toBe("D'Ávila");
    expect(name('Ana2')).toBe('Ana2');
  });
  it('sem perfil, tira do e-mail', () => {
    expect(firstName({ email: 'ana.souza@example.com' })).toBe('Ana');
  });
  it('não inventa nome de e-mail com números', () => {
    expect(firstName({ email: 'x123@example.com' })).toBe('');
  });
});
