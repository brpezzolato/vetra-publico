'use client';

import { useEffect, useMemo, useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { createClient } from '@/lib/supabase/client';
import {
  shownOn,
  VAULT_SCREENS,
  visibilityColumn,
  type VaultScreen,
} from '@/lib/vault-visibility';
import type { PiggyBankRow } from '@/lib/domain';

type VaultRow = Pick<
  PiggyBankRow,
  'id' | 'name' | 'bank' | 'show_on_home' | 'show_on_vaults' | 'show_on_summary'
>;

/**
 * Em que telas cada cofrinho aparece e soma (lib/vault-visibility.ts). Mesmo
 * oculto em todas, ele fica aqui para voltar.
 */
export function VaultVisibilitySettings() {
  const client = useMemo(() => createClient(), []);
  const [vaults, setVaults] = useState<VaultRow[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    void client
      .from('piggy_banks')
      .select('id, name, bank, show_on_home, show_on_vaults, show_on_summary')
      .is('archived_at', null)
      .order('created_at')
      .then(({ data, error: loadError }) => {
        if (!alive) return;
        if (loadError) setError('Não foi possível carregar os cofrinhos.');
        setVaults((data ?? []) as VaultRow[]);
      });
    return () => {
      alive = false;
    };
  }, [client]);

  async function toggle(vault: VaultRow, screen: VaultScreen, on: boolean) {
    const column = visibilityColumn(screen);
    setError('');
    setVaults((current) =>
      (current ?? []).map((row) =>
        row.id === vault.id ? { ...row, [column]: on } : row,
      ),
    );
    const { error: saveError } = await client
      .from('piggy_banks')
      .update({ [column]: on })
      .eq('id', vault.id);
    if (saveError) {
      setError('Não foi possível salvar. Tente de novo.');
      setVaults((current) =>
        (current ?? []).map((row) =>
          row.id === vault.id ? { ...row, [column]: !on } : row,
        ),
      );
    }
  }

  return (
    <section className="rounded-3xl border bg-card p-5 md:p-6">
      <h2 className="font-semibold">Onde cada cofrinho aparece</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Desligado, o cofrinho sai daquela tela e do total dela. Ele continua
        rendendo e aparece aqui para voltar.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-xs text-destructive">
          {error}
        </p>
      )}
      {vaults === null ? (
        <p className="mt-4 text-sm text-muted-foreground">Carregando…</p>
      ) : vaults.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          Nenhum cofrinho ativo.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border/60">
          {vaults.map((vault) => (
            <li key={vault.id} className="py-3 first:pt-0 last:pb-0">
              <p className="text-sm font-medium">{vault.name}</p>
              <p className="text-xs text-muted-foreground">{vault.bank}</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {VAULT_SCREENS.map(({ key, label }) => {
                  const id = `vault-${vault.id}-${key}`;
                  return (
                    <div
                      key={key}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-xl border px-3"
                    >
                      <label htmlFor={id} className="text-sm">
                        {label}
                      </label>
                      <Switch
                        id={id}
                        checked={shownOn(vault, key)}
                        onCheckedChange={(on) => void toggle(vault, key, on)}
                      />
                    </div>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
