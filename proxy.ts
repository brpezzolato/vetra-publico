import type { NextRequest } from 'next/server';
import { contentSecurityPolicy, createNonce } from '@/lib/csp';
import { THEME_COOKIE, THEME_COOKIE_OPTIONS } from '@/lib/theme';
import { updateSession } from '@/lib/supabase/middleware';

export async function proxy(request: NextRequest) {
  // O Next lê o nonce do cabeçalho do pedido e o põe nos próprios scripts.
  const csp = contentSecurityPolicy(createNonce(), {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    dev: process.env.NODE_ENV === 'development',
  });
  request.headers.set('Content-Security-Policy', csp);
  const response = await updateSession(request);
  response.headers.set('Content-Security-Policy', csp);
  const theme = request.cookies.get(THEME_COOKIE)?.value;
  if (theme === 'light' || theme === 'dark')
    response.cookies.set(THEME_COOKIE, theme, THEME_COOKIE_OPTIONS);
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.svg|og.png|manifest.webmanifest|icon|apple-icon|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
