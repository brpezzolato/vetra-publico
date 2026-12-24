import { createBrowserClient } from '@supabase/ssr';
import { loadingFetch } from '@/lib/loading-activity';
import { DEMO_MODE, demoClient } from '@/lib/demo/demo-client';
let subscribed = false;

export function createClient() {
  if (DEMO_MODE) return demoClient();
  const client = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      global: { fetch: loadingFetch },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    },
  );
  if (typeof window !== 'undefined' && !subscribed) {
    subscribed = true;
    let identity: string | null | undefined;
    client.auth.onAuthStateChange((event, session) => {
      const next = session?.user.id ?? null;
      // O código da recuperação já abre a sessão, e ainda falta a senha nova.
      if (next && window.location.pathname === '/auth/nova-senha') {
        identity = next;
        return;
      }
      if (
        event === 'SIGNED_OUT' ||
        (identity !== undefined && identity !== next)
      ) {
        document.documentElement.dataset.vetraLocked = 'true';
        try {
          localStorage.removeItem('vetra:dashboard-cache');
          localStorage.removeItem('vetra:card-nicknames');
          localStorage.removeItem('vetra:custom-categories');
          sessionStorage.removeItem('vetra:bank-menu-cache');
        } catch {}
        window.location.replace(next ? '/' : '/auth');
      }
      identity = next;
    });
  }
  return client;
}
