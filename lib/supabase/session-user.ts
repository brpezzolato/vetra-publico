import type { SupabaseClient, User } from '@supabase/supabase-js';

/**
 * O usuário da sessão para gravar do navegador, sem ida à rede: o
 * `auth.getUser()` consulta o servidor de login a cada clique e deixava
 * marcar, salvar e desfazer lentos (09/12/2026). Só para preencher `user_id`;
 * quem protege os dados é o RLS, que confere o token no banco. Sem sessão
 * guardada, pergunta ao servidor.
 */
export async function sessionUser(
  client: SupabaseClient,
): Promise<User | null> {
  const { data } = await client.auth.getSession();
  if (data.session?.user) return data.session.user;
  const { data: fresh } = await client.auth.getUser();
  return fresh.user;
}
