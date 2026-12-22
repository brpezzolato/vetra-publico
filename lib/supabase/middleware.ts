import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { DEMO_MODE } from '@/lib/demo/demo-client';

export async function updateSession(request: NextRequest) {
  // Modo demonstração: sem login, com os dados inventados de lib/demo.
  if (DEMO_MODE)
    return request.nextUrl.pathname === '/auth' ||
      request.nextUrl.pathname === '/desbloquear'
      ? NextResponse.redirect(new URL('/', request.url))
      : NextResponse.next({ request });
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookies) {
          cookies.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookies.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );
  // Prefer local JWT verification over a request to the Auth server. The
  // database still enforces the session and biometric policies below.
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  const user =
    !authError && typeof auth?.claims?.sub === 'string' ? auth.claims : null;
  const authRoute = request.nextUrl.pathname.startsWith('/auth');
  const offlineRoute = request.nextUrl.pathname === '/offline';
  const path = request.nextUrl.pathname;
  const api = path.startsWith('/api/');
  const securityRoute =
    path.startsWith('/api/security/') || path === '/desbloquear';
  const publicApi = path === '/api/cdi';
  // Textos legais abrem para qualquer um, com ou sem sessão.
  const legalRoute = path === '/privacidade' || path === '/termos';
  const redirect = (pathname: string) => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = '';
    const result = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => result.cookies.set(cookie));
    result.headers.set('Cache-Control', 'private, no-store');
    return result;
  };
  if (!user && !authRoute && !offlineRoute && !legalRoute && !api) {
    return redirect('/auth');
  }
  if (user && !offlineRoute && !legalRoute && !publicApi && !securityRoute) {
    const security = await supabase.rpc('vetra_security_status');
    if (security.error || !security.data)
      return NextResponse.json(
        { error: 'Verificação de segurança indisponível.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    if (!security.data.unlocked)
      return api
        ? NextResponse.json(
            { error: 'Desbloqueie o Vetra.' },
            { status: 423, headers: { 'Cache-Control': 'no-store' } },
          )
        : redirect('/desbloquear');
  }
  if (user && request.nextUrl.pathname === '/auth') {
    return redirect('/');
  }
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
