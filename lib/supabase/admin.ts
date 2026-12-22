import { createClient } from '@supabase/supabase-js';
import { DEMO_MODE, demoClient } from '@/lib/demo/demo-client';

// Never import this module into a Client Component.
export function securityAdmin() {
  if (typeof window !== 'undefined') throw new Error('Server only');
  if (DEMO_MODE) return demoClient();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('Security service is not configured');
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
