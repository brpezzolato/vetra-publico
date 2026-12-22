'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Archive,
  ArchiveRestore,
  BellOff,
  CheckCheck,
  ExternalLink,
  Mail,
  MailOpen,
  MoreHorizontal,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { AppHeader } from '@/components/app-header';
import { NavigationBackButton } from '@/components/navigation-back-button';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  noticeTarget,
  noticeIcon,
  noticeTime,
  type Notice,
} from '@/lib/notifications';
import { cn } from '@/lib/utils';
import { GroupedRow, GroupedSection, RowIcon } from '@/components/grouped-list';

/* Central de notificações (aberta pelo sininho): filtro e, por notificação,
   lida/não lida, arquivar, abrir e excluir. Arquivada sai do sininho. */

type Filter = 'all' | 'unread' | 'archived';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'unread', label: 'Não lidas' },
  { value: 'archived', label: 'Arquivadas' },
];

const LIMIT = 200;

/** Hoje, Ontem, dia da semana (últimos 7 dias) ou a data. */
function dayLabel(iso: string, today = new Date()) {
  const day = new Date(iso);
  const start = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diff = Math.round((start(today) - start(day)) / 86_400_000);
  if (diff <= 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  if (diff < 7) {
    const weekday = day.toLocaleDateString('pt-BR', { weekday: 'long' });
    return weekday.charAt(0).toUpperCase() + weekday.slice(1);
  }
  return day.toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    ...(day.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}),
  });
}

function groupByDay(items: Notice[]) {
  const sections: { label: string; items: Notice[] }[] = [];
  for (const notice of items) {
    const label = dayLabel(notice.created_at);
    const last = sections.at(-1);
    if (last?.label === label) last.items.push(notice);
    else sections.push({ label, items: [notice] });
  }
  return sections;
}

/** Avisa o sininho para recontar. */
const ping = () => window.dispatchEvent(new Event('vetra:notifications'));

export function NotificationsPage() {
  const db = useMemo(() => createClient(), []);
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('all');
  const [items, setItems] = useState<Notice[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Notice | 'archived' | 'all' | null>(
    null,
  );

  const load = useCallback(async () => {
    let query = db
      .from('app_notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .order('id')
      .limit(LIMIT);
    query =
      filter === 'archived'
        ? query.not('archived_at', 'is', null)
        : query.is('archived_at', null);
    if (filter === 'unread') query = query.is('read_at', null);
    const result = await query;
    if (result.error)
      setError('Não foi possível carregar as notificações. Tente de novo.');
    else {
      setItems((result.data ?? []) as Notice[]);
      setError('');
    }
    setLoaded(true);
  }, [db, filter]);

  useEffect(() => {
    let live = true;
    void Promise.resolve().then(() => {
      if (live) return load();
    });
    return () => {
      live = false;
    };
  }, [load]);

  /** Muda campos de uma ou mais notificações e recarrega. */
  const patch = async (
    ids: string[],
    values: Partial<Pick<Notice, 'read_at' | 'archived_at'>>,
  ) => {
    if (!ids.length || busy) return;
    setBusy(true);
    const result = await db
      .from('app_notifications')
      .update(values)
      .in('id', ids);
    if (result.error) setError('Não foi possível salvar. Tente de novo.');
    await load();
    ping();
    setBusy(false);
  };

  const remove = async () => {
    if (!confirm || busy) return;
    setBusy(true);
    const query = db.from('app_notifications').delete();
    // "Todas" apaga também as que passam do limite da lista; arquivada fica.
    const result =
      confirm === 'all'
        ? await query.is('archived_at', null)
        : await query.in(
            'id',
            confirm === 'archived'
              ? items.map((notice) => notice.id)
              : [confirm.id],
          );
    if (result.error) setError('Não foi possível excluir. Tente de novo.');
    setConfirm(null);
    await load();
    ping();
    setBusy(false);
  };

  const now = () => new Date().toISOString();
  const unreadIds = items.filter((n) => !n.read_at).map((n) => n.id);

  // Por dia, como a Central de Notificações do iPhone.
  const sections = groupByDay(items);

  const open = (notice: Notice) => {
    const target = noticeTarget(notice);
    if (!notice.read_at) void patch([notice.id], { read_at: now() });
    if (target) router.push(target);
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <AppHeader onRefresh={() => window.location.reload()} />
      <div className="app-container mx-auto max-w-2xl pt-4 pb-28 md:py-9">
        <NavigationBackButton fallback="/" className="mb-4" />
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[34px] leading-none font-bold tracking-[-0.02em]">
              Notificações
            </h1>
            <p className="mt-2 text-[15px] text-muted-foreground">
              {!loaded
                ? 'Carregando…'
                : filter === 'archived'
                  ? `${items.length} arquivada${items.length === 1 ? '' : 's'}`
                  : unreadIds.length
                    ? `${unreadIds.length} não lida${unreadIds.length === 1 ? '' : 's'}`
                    : 'Tudo lido'}
            </p>
          </div>
          {/* Ações em massa num menu só: a tela fica limpa. */}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="glass"
                  size="icon"
                  className="size-11 shrink-0"
                  aria-label="Mais ações"
                  disabled={busy || !items.length}
                />
              }
            >
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {filter !== 'archived' && (
                <DropdownMenuItem
                  disabled={!unreadIds.length}
                  onClick={() => void patch(unreadIds, { read_at: now() })}
                >
                  <CheckCheck />
                  Marcar todas como lidas
                </DropdownMenuItem>
              )}
              {/* Como antes: "Excluir todas" só no filtro Todas (apaga
                  também as lidas), "Esvaziar" só nas arquivadas. */}
              {filter === 'all' && <DropdownMenuSeparator />}
              {filter !== 'unread' && (
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() =>
                    setConfirm(filter === 'archived' ? 'archived' : 'all')
                  }
                >
                  <Trash2 />
                  {filter === 'archived'
                    ? 'Esvaziar arquivadas'
                    : 'Excluir todas'}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="mt-5 flex gap-2">
          {FILTERS.map((option) => (
            <Button
              key={option.value}
              size="sm"
              variant={filter === option.value ? 'glass' : 'glass-quiet'}
              aria-pressed={filter === option.value}
              onClick={() => {
                setLoaded(false);
                setFilter(option.value);
              }}
            >
              {option.label}
            </Button>
          ))}
        </div>

        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="mt-6">
          {!loaded && (
            <GroupedSection>
              {[0, 1, 2, 3].map((row) => (
                <GroupedRow
                  key={row}
                  icon={<Skeleton className="size-8 rounded-[9px]" />}
                  title={<Skeleton className="h-4 w-44" />}
                  subtitle={<Skeleton className="mt-1 h-3 w-56" />}
                />
              ))}
            </GroupedSection>
          )}

          {loaded && !items.length && (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <span className="grid size-16 place-items-center rounded-full bg-muted">
                {filter === 'archived' ? (
                  <Archive className="size-7 text-muted-foreground" />
                ) : (
                  <BellOff className="size-7 text-muted-foreground" />
                )}
              </span>
              <p className="mt-4 text-[17px] font-semibold">
                {filter === 'archived'
                  ? 'Nada arquivado'
                  : filter === 'unread'
                    ? 'Você está em dia'
                    : 'Nenhuma notificação'}
              </p>
              <p className="mt-1 max-w-64 text-[15px] text-muted-foreground">
                {filter === 'archived'
                  ? 'O que você arquivar aparece aqui.'
                  : 'Compras, rendimentos e avisos dos bancos aparecem aqui.'}
              </p>
            </div>
          )}

          {loaded &&
            sections.map((section) => (
              <GroupedSection key={section.label} title={section.label}>
                {section.items.map((notice) => {
                  const Icon = noticeIcon(notice);
                  const unread = !notice.read_at;
                  return (
                    <GroupedRow
                      key={notice.id}
                      className="transition-colors duration-100 active:bg-muted/70"
                      icon={
                        <span className="relative grid place-items-center self-center">
                          <RowIcon icon={Icon} />
                          {unread && (
                            <span
                              aria-hidden="true"
                              className="absolute -top-1 -left-1 size-2.5 rounded-full bg-sky-500 ring-2 ring-card"
                            />
                          )}
                        </span>
                      }
                      title={
                        <button
                          type="button"
                          aria-label={`${notice.title}${unread ? ' (não lida)' : ''}, ${noticeTime(notice.created_at)}`}
                          onClick={() => open(notice)}
                          className="block w-full text-left after:absolute after:inset-0 after:content-['']"
                        >
                          <span
                            className={cn(
                              'block min-w-0',
                              unread ? 'font-semibold' : 'font-medium',
                            )}
                          >
                            {notice.title}
                            {unread && (
                              <span className="sr-only"> (não lida)</span>
                            )}
                          </span>
                        </button>
                      }
                      subtitle={
                        <span className="block whitespace-pre-line break-words">
                          {notice.body}
                        </span>
                      }
                      trailing={
                        <>
                          <time
                            dateTime={notice.created_at}
                            aria-hidden="true"
                            className="shrink-0 text-[12px] text-muted-foreground tabular-nums"
                          >
                            {noticeTime(notice.created_at)}
                          </time>
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="relative z-1 -mr-2 -ml-1 size-9 shrink-0 text-muted-foreground"
                                  aria-label={`Ações de ${notice.title}`}
                                  disabled={busy}
                                />
                              }
                            >
                              <MoreHorizontal />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                              {noticeTarget(notice) && (
                                <DropdownMenuItem onClick={() => open(notice)}>
                                  <ExternalLink />
                                  Abrir
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                onClick={() =>
                                  void patch([notice.id], {
                                    read_at: notice.read_at ? null : now(),
                                  })
                                }
                              >
                                {notice.read_at ? <Mail /> : <MailOpen />}
                                {notice.read_at
                                  ? 'Marcar como não lida'
                                  : 'Marcar como lida'}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  void patch([notice.id], {
                                    archived_at: notice.archived_at
                                      ? null
                                      : now(),
                                  })
                                }
                              >
                                {notice.archived_at ? (
                                  <ArchiveRestore />
                                ) : (
                                  <Archive />
                                )}
                                {notice.archived_at
                                  ? 'Desarquivar'
                                  : 'Arquivar'}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => setConfirm(notice)}
                              >
                                <Trash2 />
                                Excluir
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </>
                      }
                    />
                  );
                })}
              </GroupedSection>
            ))}
          {items.length >= LIMIT && (
            <p className="mt-3 px-4 text-[13px] text-muted-foreground">
              Mostrando as {LIMIT} mais recentes.
            </p>
          )}
        </div>
      </div>

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(value) => {
          if (!value && !busy) setConfirm(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === 'all'
                ? 'Excluir todas as notificações?'
                : confirm === 'archived'
                  ? 'Esvaziar arquivadas?'
                  : 'Excluir notificação?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === 'all'
                ? 'Todas as notificações serão excluídas de vez. As arquivadas ficam.'
                : confirm === 'archived'
                  ? `As ${items.length} notificações arquivadas serão excluídas de vez.`
                  : 'Ela será excluída de vez. Para só tirar da frente, use Arquivar.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="glass-destructive"
              disabled={busy}
              onClick={() => void remove()}
            >
              {busy ? 'Excluindo…' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
