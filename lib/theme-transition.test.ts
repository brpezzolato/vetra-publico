import { describe, expect, it } from 'vitest';
import { coverRadius } from './theme-transition';

describe('coverRadius', () => {
  it('alcança o canto mais distante, de qualquer ponto', () => {
    expect(coverRadius(0, 0, 300, 400)).toBe(500);
    expect(coverRadius(300, 400, 300, 400)).toBe(500);
    expect(coverRadius(150, 200, 300, 400)).toBe(250);
  });
});
