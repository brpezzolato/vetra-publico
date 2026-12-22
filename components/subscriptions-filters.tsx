'use client';

import {
  CircleAlert,
  CircleCheck,
  Clock,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { BoardDay, BoardFilter } from '@/lib/subscription-board';
import { cn } from '@/lib/utils';

/* Os dias do mês que têm assinatura (tocar filtra a grade) e os chips de
   estado: Faltam · Pagas · Todas · Outra pessoa · Pausadas. */

const weekday = (day: string) =>
  new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' })
    .format(new Date(`${day}T12:00:00Z`))
    .replace('.', '');

const shortMonth = (day: string) =>
  new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' })
    .format(new Date(`${day}T12:00:00Z`))
    .replace('.', '');

const TONE: Record<
  BoardDay['tone'],
  { icon: LucideIcon; label: string; color: string; dot: string }
> = {
  late: {
    icon: CircleAlert,
    label: 'atrasada',
    color: 'text-amber-600 dark:text-amber-400',
    dot: 'bg-amber-500',
  },
  due: {
    icon: Clock,
    label: 'a pagar',
    color: 'text-sky-600 dark:text-sky-400',
    dot: 'bg-sky-500',
  },
  paid: {
    icon: CircleCheck,
    label: 'paga',
    color: 'text-emerald-600 dark:text-emerald-400',
    dot: 'bg-emerald-500',
  },
  other: {
    icon: UsersRound,
    label: 'de outra pessoa',
    color: 'text-violet-600 dark:text-violet-400',
    dot: 'bg-violet-500',
  },
};

export function SubscriptionsDays({
  days,
  month,
  today,
  selected,
  onSelect,
}: {
  days: BoardDay[];
  /** O mês da tela (AAAA-MM): a atrasada de antes mostra o mês dela. */
  month: string;
  today: string;
  selected: string | null;
  onSelect: (day: string | null) => void;
}) {
  if (!days.length) return null;
  return (
    <section aria-labelledby="subscription-days">
      <h2 id="subscription-days" className="text-sm font-semibold">
        Dias de cobrança
      </h2>
      <ScrollArea
        orientation="horizontal"
        className="scroll-bleed mt-2 md:[--bleed:2rem]"
      >
        <ul className="flex gap-2 py-1">
          {days.map((day) => {
            const tone = TONE[day.tone];
            const Icon = tone.icon;
            const active = selected === day.day;
            const isToday = day.day === today;
            const count = day.entries.length;
            return (
              <li key={day.day}>
                <button
                  type="button"
                  aria-pressed={active}
                  aria-label={`Dia ${Number(day.day.slice(8))}: ${count} assinatura${count > 1 ? 's' : ''}, ${tone.label}`}
                  onClick={() => onSelect(active ? null : day.day)}
                  className={cn(
                    'vetra-glass flex w-16 shrink-0 flex-col items-center gap-1 rounded-2xl px-2 py-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2',
                    active && 'vetra-glass-primary',
                  )}
                >
                  <span
                    className={cn(
                      'text-[11px] uppercase',
                      active ? 'opacity-80' : 'text-muted-foreground',
                      isToday && 'font-semibold',
                    )}
                  >
                    {isToday
                      ? 'hoje'
                      : day.day.startsWith(month)
                        ? weekday(day.day)
                        : shortMonth(day.day)}
                  </span>
                  <span className="text-xl leading-none font-semibold tabular-nums">
                    {Number(day.day.slice(8))}
                  </span>
                  <span className="flex items-center gap-1">
                    <Icon
                      aria-hidden="true"
                      className={cn('size-3.5', !active && tone.color)}
                    />
                    {count > 1 && (
                      <span className="text-[11px] font-medium tabular-nums">
                        {count}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </ScrollArea>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        {(['paid', 'due', 'late', 'other'] as const)
          .filter((tone) => days.some((day) => day.tone === tone))
          .map((tone) => (
            <li key={tone} className="flex items-center gap-1">
              <span className={cn('size-1.5 rounded-full', TONE[tone].dot)} />
              {TONE[tone].label}
            </li>
          ))}
      </ul>
    </section>
  );
}

export function SubscriptionsFilterChips({
  filter,
  counts,
  day,
  onFilter,
  onClearDay,
}: {
  filter: BoardFilter;
  counts: Record<BoardFilter, number>;
  day: string | null;
  onFilter: (filter: BoardFilter) => void;
  onClearDay: () => void;
}) {
  const options = (
    [
      ['all', 'Todas'],
      ['pending', 'Faltam'],
      ['paid', 'Pagas'],
      ['paused', 'Pausadas'],
    ] as const
  ).filter(
    ([value]) => !['others', 'paused'].includes(value) || counts[value] > 0,
  );
  return (
    // Dentro da margem da página, sem vazar até a borda.
    <ScrollArea orientation="horizontal">
      <fieldset className="m-0 flex min-w-0 gap-2 border-0 p-0 py-1">
        <legend className="sr-only">Filtrar assinaturas</legend>
        {day && (
          <button
            type="button"
            onClick={onClearDay}
            aria-label={`Tirar o filtro do dia ${Number(day.slice(8))}`}
            className="vetra-glass vetra-glass-primary flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2"
          >
            Dia {Number(day.slice(8))}
            <X className="size-4" />
          </button>
        )}
        {options.map(([value, label]) => {
          const active = !day && filter === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => onFilter(value)}
              className={cn(
                'vetra-glass flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2',
                active && 'vetra-glass-primary',
              )}
            >
              {label}
              <span
                className={cn(
                  'tabular-nums',
                  !active && 'text-muted-foreground',
                )}
              >
                {counts[value]}
              </span>
            </button>
          );
        })}
      </fieldset>
    </ScrollArea>
  );
}
