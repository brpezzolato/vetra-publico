'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Plus, Tag, Trash2 } from 'lucide-react';
import { GroupedRow, GroupedSection, RowIcon } from '@/components/grouped-list';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  allCategories,
  CATEGORY_MAX,
  categoryError,
  cleanCategory,
  noCategories,
  readCategories,
  subscribeCategories,
  writeCategories,
} from '@/lib/custom-categories';
import { EXPENSE_CATEGORIES } from '@/lib/expense-categories';
import { createClient } from '@/lib/supabase/client';
import { sessionUser } from '@/lib/supabase/session-user';

const useCustomCategories = () =>
  useSyncExternalStore(subscribeCategories, readCategories, noCategories);

/** Todas as categorias de gasto para escolher: as fixas e as criadas. */
export function useExpenseCategories() {
  const custom = useCustomCategories();
  return useMemo(() => allCategories(custom), [custom]);
}

async function loadCategories() {
  const { data, error } = await createClient()
    .from('custom_categories')
    .select('name');
  if (error) throw error;
  writeCategories((data ?? []).map((row) => row.name as string));
}

/** Busca as categorias criadas ao abrir o app (layout). */
export function CustomCategoriesLoader() {
  useEffect(() => {
    void (async () => {
      const { data } = await createClient().auth.getSession();
      if (data.session) await loadCategories();
    })().catch(() => undefined);
  }, []);
  return null;
}

/** Configurações → Categorias. */
export function CategorySettings() {
  const supabase = useMemo(() => createClient(), []);
  const custom = useCustomCategories();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadCategories().catch(() =>
      setError('Não foi possível atualizar a lista de categorias.'),
    );
  }, []);

  async function add(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const problem = categoryError(name, custom);
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    try {
      const user = await sessionUser(supabase);
      if (!user) throw new Error('sem sessão');
      const clean = cleanCategory(name);
      const { error: failure } = await supabase
        .from('custom_categories')
        .insert({ user_id: user.id, name: clean });
      // 23505: já criada em outro aparelho.
      if (failure && failure.code !== '23505') throw failure;
      if (failure) await loadCategories();
      else writeCategories([...readCategories(), clean]);
      setName('');
    } catch {
      setError('Não foi possível adicionar a categoria. Tente de novo.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(category: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { error: failure } = await supabase
        .from('custom_categories')
        .delete()
        .eq('name', category);
      if (failure) throw failure;
      writeCategories(readCategories().filter((item) => item !== category));
    } catch {
      setError('Não foi possível remover a categoria. Tente de novo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <GroupedSection title="Nova categoria">
        <form onSubmit={add} className="flex items-center gap-2 p-3">
          <Input
            value={name}
            maxLength={CATEGORY_MAX}
            placeholder="Ex.: Viagem"
            aria-label="Nome da categoria"
            className="h-11 flex-1"
            onChange={(event) => {
              setName(event.target.value);
              setError('');
            }}
          />
          <Button
            type="submit"
            variant="glass"
            className="h-11"
            disabled={busy || !name.trim()}
          >
            <Plus />
            Adicionar
          </Button>
        </form>
        {error && (
          <p role="alert" className="px-4 pb-3 text-sm text-destructive">
            {error}
          </p>
        )}
      </GroupedSection>
      <GroupedSection
        title="Criadas por você"
        footer="Remover tira a categoria das listas de escolha. As compras que já estão nela continuam como estão."
      >
        {custom.length ? (
          custom.map((category) => (
            <GroupedRow
              key={category}
              icon={<RowIcon icon={Tag} />}
              title={<span className="block truncate">{category}</span>}
              trailing={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={busy}
                  onClick={() => void remove(category)}
                  aria-label={`Remover ${category}`}
                  className="-mr-2 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 />
                </Button>
              }
            />
          ))
        ) : (
          <GroupedRow
            icon={<RowIcon icon={Tag} />}
            title={
              <span className="text-muted-foreground">
                Nenhuma por enquanto
              </span>
            }
          />
        )}
      </GroupedSection>
      <GroupedSection title="Do Vetra">
        {EXPENSE_CATEGORIES.map((category) => (
          <GroupedRow
            key={category}
            icon={<RowIcon icon={Tag} />}
            title={category}
          />
        ))}
      </GroupedSection>
    </>
  );
}
