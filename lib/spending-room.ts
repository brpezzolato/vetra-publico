import type { SupabaseClient } from '@supabase/supabase-js';
import { sessionUser } from './supabase/session-user';

/** Saldo ou limite tirado do "Ainda dá para gastar". Conta, cartão ou
 * benefício novo entra contando. */
export type Exclusion = { kind: 'account' | 'card'; key: string };

/** Grava a escolha em `spending_room_exclusions`. `false` se falhou. */
export async function saveRoomChoice(
  client: SupabaseClient,
  { kind, key }: Exclusion,
  include: boolean,
) {
  const user = await sessionUser(client);
  if (!user) return false;
  const table = client.from('spending_room_exclusions');
  const { error } = include
    ? await table.delete().eq('kind', kind).eq('key', key)
    : await table.upsert(
        { user_id: user.id, kind, key },
        { onConflict: 'user_id,kind,key' },
      );
  return !error;
}
