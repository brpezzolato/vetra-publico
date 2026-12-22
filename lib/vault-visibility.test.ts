import { describe, expect, it } from 'vitest';
import { shownOn } from './vault-visibility';

describe('shownOn', () => {
  it('sem a coluna aparece; desligado só sai daquela tela', () => {
    expect(shownOn({}, 'home')).toBe(true);
    const bank = { show_on_home: false, show_on_vaults: true };
    expect(shownOn(bank, 'home')).toBe(false);
    expect(shownOn(bank, 'vaults')).toBe(true);
    expect(shownOn(bank, 'summary')).toBe(true);
  });
});
