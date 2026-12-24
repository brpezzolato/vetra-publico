'use client';

import {
  CalendarClock,
  Check,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  Link2,
  Pause,
  Pencil,
  Play,
  Trash2,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useCardName } from '@/components/card-name';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { Private } from '@/components/private-value';
import { Button } from '@/components/ui/button';
import { money } from '@/lib/money';
import { resolveCardBank, type PaymentCard } from '@/lib/payment-cards';
import { daysUntil, type BoardEntry } from '@/lib/subscription-board';
import type { SubscriptionMatch } from '@/lib/subscription-charges';
import { cn } from '@/lib/utils';

/* Um cartão da grade: o logo do banco que paga, o valor, uma faixa com o
   estado do mês, as últimas cobranças e as ações à vista. */

const ddmm = (day: string) => day.slice(5).split('-').reverse().join('/');
const full = (day: string) => day.split('-').reverse().join('/');

type Band = {
  icon: LucideIcon;
  title: string;
  detail?: string;
  tone: string;
};

function band(
  entry: BoardEntry,
  today: string,
  cardName: (account: string) => string,
  match?: SubscriptionMatch,
) {
  const next = match?.nextDate ?? entry.item.next_date;
  switch (entry.kind) {
    case 'paid':
      return {
        icon: CircleCheck,
        title: `Paga em ${ddmm(entry.day)} · próxima ${ddmm(next)}`,
        detail: `Próxima em ${full(next)}`,
        tone: 'text-emerald-600 dark:text-emerald-400',
      };
    case 'passed':
      return {
        icon: CircleDashed,
        title: `Dia ${ddmm(entry.day)} passou sem cobrança vinculada`,
        detail: 'Se ela veio com outro nome, vincule em Cobranças.',
        tone: 'text-muted-foreground',
      };
    case 'late':
      return {
        icon: CircleAlert,
        title: `Atrasada · a de ${ddmm(entry.day)} não apareceu`,
        detail: 'Se ela veio com outro nome, vincule em Cobranças.',
        tone: 'text-amber-600 dark:text-amber-400',
      };
    case 'due': {
      const days = daysUntil(entry.day, today);
      return {
        icon: Clock,
        title:
          days > 1
            ? `Vence em ${days} dias · ${ddmm(entry.day)}`
            : days === 1
              ? `Vence amanhã · ${ddmm(entry.day)}`
              : days === 0
                ? 'Vence hoje'
                : `Era para ${ddmm(entry.day)}; falta registrar`,
        detail: `${days >= 0 ? `Dia ${ddmm(entry.day)} · ` : ''}no ${cardName(entry.account)}`,
        tone: 'text-sky-600 dark:text-sky-400',
      };
    }
    case 'other':
      return {
        icon: UsersRound,
        title: `Cai dia ${ddmm(entry.day)} · fora das suas contas`,
        detail: `Cai dia ${full(entry.day)} · não entra nas suas contas`,
        tone: 'text-muted-foreground',
      };
    case 'later':
      return {
        icon: CalendarClock,
        title: `Anual · próxima em ${full(entry.day)}`,
        detail: 'Anual: não cai neste mês.',
        tone: 'text-muted-foreground',
      };
    case 'paused':
      return {
        icon: Pause,
        title: 'Pausada · fora das contas',
        detail: 'Fora das contas até você retomar.',
        tone: 'text-muted-foreground',
      };
  }
}

export function SubscriptionCard({
  entry,
  match,
  cards,
  today,
  busy,
  onEdit,
  onToggle,
  onCharges,
  onRegister,
  onDelete,
}: {
  entry: BoardEntry;
  match?: SubscriptionMatch;
  cards: PaymentCard[];
  today: string;
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onCharges: () => void;
  /** Lança a cobrança deste ciclo; sem ela, já caiu. */
  onRegister?: () => void;
  onDelete: () => void;
}) {
  const cardName = useCardName();
  const { item } = entry;
  const other = item.paid_by_me === false;
  const paused = entry.kind === 'paused';
  // O mesmo cartão da reserva: a paga no cartão onde caiu, a que falta no
  // cadastrado (lib/subscription-month.ts).
  const account = entry.account;
  const status: Band = band(entry, today, cardName, match);
  const StatusIcon = status.icon;

  return (
    <article
      className={cn(
        'flex min-w-0 flex-col rounded-3xl border bg-card',
        paused && 'opacity-70',
      )}
    >
      <div className="flex min-w-0 items-center gap-3.5 p-4">
        <div className={cn('shrink-0', paused && 'grayscale')}>
          {other ? (
            <OtherPersonCard />
          ) : (
            <span className="block">
              <PaymentCardIcon bankId={resolveCardBank(account, cards)} />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-baseline justify-between gap-3">
            <h3 className="truncate text-[15px] font-semibold capitalize">
              {item.merchant}
            </h3>
            <p className="shrink-0 text-[15px] font-semibold tabular-nums">
              <Private>{money(entry.amount)}</Private>
              {item.frequency === 'yearly' && (
                <span className="ml-0.5 text-xs font-normal text-muted-foreground">
                  /ano
                </span>
              )}
            </p>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {other ? 'Outra pessoa paga' : cardName(account)}
          </p>
          <p
            className={cn(
              'mt-1.5 flex min-w-0 items-center gap-1.5 text-xs font-medium',
              status.tone,
            )}
          >
            <StatusIcon aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">{status.title}</span>
          </p>
        </div>
      </div>

      {onRegister && (
        <div className="px-4 pb-4">
          <Button
            variant="glass"
            size="sm"
            className="w-full"
            disabled={busy}
            onClick={onRegister}
          >
            <Check />
            Registrar cobrança
          </Button>
        </div>
      )}
      <div className="grid grid-cols-4 border-t">
        <Action icon={Pencil} label="Editar" onClick={onEdit} />
        <Action
          icon={item.active ? Pause : Play}
          label={item.active ? 'Pausar' : 'Retomar'}
          disabled={busy}
          onClick={onToggle}
        />
        <Action
          icon={Link2}
          label="Cobranças"
          disabled={busy || !item.active || other}
          onClick={onCharges}
        />
        <Action
          icon={Trash2}
          label="Excluir"
          destructive
          disabled={busy}
          onClick={onDelete}
          ariaLabel={`Excluir ${item.merchant}`}
        />
      </div>
    </article>
  );
}

/** No lugar do logo: não é cartão seu, então nada de banco. */
function OtherPersonCard() {
  return (
    <span
      aria-hidden="true"
      className="flex size-10 items-center justify-center rounded-full border border-dashed border-foreground/25 bg-muted/50 text-muted-foreground"
    >
      <UsersRound className="size-4" />
    </span>
  );
}

function Action({
  icon: Icon,
  label,
  onClick,
  disabled,
  destructive,
  ariaLabel,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
  ariaLabel?: string;
}) {
  return (
    <Button
      variant="ghost"
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn(
        'h-11 min-w-0 gap-1.5 rounded-none px-1 text-xs font-medium text-muted-foreground first:rounded-bl-3xl last:rounded-br-3xl hover:text-foreground',
        destructive && 'text-destructive hover:text-destructive',
      )}
    >
      <Icon className="size-3.5" />
      <span className="truncate">{label}</span>
    </Button>
  );
}
