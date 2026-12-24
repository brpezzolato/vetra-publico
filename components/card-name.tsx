'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  displayCardName,
  nicknamesOf,
  noNicknames,
  readNicknames,
  subscribeNicknames,
  writeNicknames,
} from '@/lib/card-nicknames';
import { createClient } from '@/lib/supabase/client';

/** Função que dá o nome para mostrar de um cartão (apelido ou nome). */
export function useCardName() {
  const nicknames = useSyncExternalStore(
    subscribeNicknames,
    readNicknames,
    noNicknames,
  );
  return useCallback(
    (account: string) => displayCardName(account, nicknames),
    [nicknames],
  );
}

/** O nome do cartão na tela. Use sempre isto no lugar de `{card.account}`. */
export function CardName({ account }: { account: string }) {
  return useCardName()(account);
}

/** Busca os apelidos ao abrir o app (layout). */
export function CardNicknamesLoader() {
  useEffect(() => {
    let active = true;
    const client = createClient();
    void (async () => {
      const { data: auth } = await client.auth.getSession();
      if (!auth.session) return;
      const { data, error } = await client
        .from('payment_cards')
        .select('account, nickname');
      if (active && !error && data) writeNicknames(nicknamesOf(data));
    })().catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  return null;
}
