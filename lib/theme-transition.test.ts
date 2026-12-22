import { describe, expect, it } from 'vitest';
import { coverRadius, themeOrigin } from './theme-transition';

const button = {
  getBoundingClientRect: () => ({ left: 10, top: 20, width: 40, height: 60 }),
} as Element;

describe('troca de tema em círculo', () => {
  it('nasce no toque; pelo teclado, no centro do botão', () => {
    const event = { clientX: 5, clientY: 6, currentTarget: button };
    expect(themeOrigin({ ...event, detail: 1 })).toEqual({ x: 5, y: 6 });
    expect(themeOrigin({ ...event, detail: 0 })).toEqual({ x: 30, y: 50 });
  });
  it('alcança o canto mais distante', () => {
    expect(coverRadius({ x: 0, y: 0 }, 300, 400)).toBe(500);
    expect(coverRadius({ x: 300, y: 400 }, 300, 400)).toBe(500);
    expect(coverRadius({ x: 150, y: 200 }, 300, 400)).toBe(250);
  });
});
