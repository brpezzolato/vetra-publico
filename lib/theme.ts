/* O tema escolhido, guardado num cookie deste aparelho: o servidor já monta a
   página na cor certa, sem piscar. Sem escolha, escuro. */

export const THEME_COOKIE = 'vetra-theme';
const YEAR_S = 31_536_000;

export const isDark = (value: string | undefined) => value !== 'light';

/** O Safari guarda por só 7 dias o cookie posto pelo navegador; por isso o
 * proxy.ts o renova pelo servidor, com estas opções. */
export const THEME_COOKIE_OPTIONS = {
  path: '/',
  maxAge: YEAR_S,
  sameSite: 'lax',
} as const;

export function rememberTheme(dark: boolean) {
  document.cookie = `${THEME_COOKIE}=${dark ? 'dark' : 'light'}; Path=/; Max-Age=${YEAR_S}; SameSite=Lax`;
}
