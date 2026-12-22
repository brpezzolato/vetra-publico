import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Quem está na página, sem ida ao servidor de login: `getClaims` confere o
 * token localmente (chave assimétrica) e só consulta o Auth se precisar. O
 * proxy já validou a sessão e o desbloqueio antes de a página rodar; o
 * `getUser()` em cada página somava uma ida e volta antes das consultas
 * (09/12/2026). Os dados seguem protegidos pelo RLS.
 */
export async function pageUser(
  client: SupabaseClient,
): Promise<{ id: string } | null> {
  const { data, error } = await client.auth.getClaims();
  const id = data?.claims?.sub;
  return !error && typeof id === 'string' ? { id } : null;
}
