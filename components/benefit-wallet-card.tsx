'use client';

import {
  Bus,
  Fuel,
  Gift,
  GraduationCap,
  HeartPulse,
  Plus,
  ShoppingBasket,
  Ticket,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useId } from 'react';
import { Private } from '@/components/private-value';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { BenefitBalance, BenefitForecast } from '@/lib/benefit-cycle';
import { benefitName, type BenefitType } from '@/lib/benefits';
import { money } from '@/lib/money';
import { cn } from '@/lib/utils';

export const BENEFIT_ICON: Record<BenefitType, LucideIcon> = {
  refeicao: UtensilsCrossed,
  alimentacao: ShoppingBasket,
  transporte: Bus,
  combustivel: Fuel,
  saude: HeartPulse,
  cultura: Ticket,
  educacao: GraduationCap,
  livre: Wallet,
  outro: Gift,
};

export const shortDay = (day: string) =>
  `${day.slice(8, 10)}/${day.slice(5, 7)}`;

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) /
      86_400_000,
  );

/** O ritmo de gasto: frase, barra até o próximo depósito e a média. Vermelho
 * só quando o saldo não aguenta. */
function Forecast({
  forecast,
  today,
}: {
  forecast: BenefitForecast;
  today: string;
}) {
  const { nextDeposit, runsOutOn, leftover } = forecast;
  // Sem depósito previsto não há o que "não aguentar": só a data.
  const short = !forecast.lasts && nextDeposit !== null;
  const gap = short ? daysBetween(runsOutOn, nextDeposit) : 0;
  const covered = nextDeposit
    ? Math.min(
        100,
        Math.max(
          4,
          (daysBetween(today, runsOutOn) / daysBetween(today, nextDeposit)) *
            100,
        ),
      )
    : null;
  return (
    <div className="mt-4 border-t border-border/70 pt-4">
      <p className={cn('text-sm font-medium', short && 'text-destructive')}>
        {forecast.lasts
          ? 'Dura até o próximo depósito'
          : `Acaba por volta de ${shortDay(runsOutOn)}`}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {leftover !== null && nextDeposit ? (
          <>
            Sobra cerca de <Private>{money(leftover)}</Private> em{' '}
            {shortDay(nextDeposit)}
          </>
        ) : short ? (
          `${gap} ${gap === 1 ? 'dia' : 'dias'} antes do próximo depósito`
        ) : (
          'No ritmo de gasto deste ciclo'
        )}
        {' · '}
        <Private>{money(forecast.perDay)}</Private> por dia
      </p>
      {covered !== null && (
        <div
          aria-hidden="true"
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/10"
        >
          <div
            className={cn(
              'h-full rounded-full',
              short ? 'bg-destructive' : 'bg-foreground/60',
            )}
            style={{ width: `${covered}%` }}
          />
        </div>
      )}
    </div>
  );
}

/** Um saldo da empresa: quanto tem, quanto dá hoje, previsão e ações. */
export function BenefitWalletCard({
  benefit,
  today,
  counted,
  onCount,
  onBalance,
  onDeposit,
}: {
  benefit: BenefitBalance;
  today: string;
  /** Entra no "Ainda dá para gastar"? */
  counted: boolean;
  onCount: (counted: boolean) => void;
  onBalance: () => void;
  onDeposit: () => void;
}) {
  const id = useId();
  const Icon = BENEFIT_ICON[benefit.type];
  const { over, spent, allowance, left, until, days } = benefit.today;
  return (
    <section className="rounded-3xl border bg-card p-5">
      <h2 className="flex items-center gap-2.5 text-sm font-medium">
        <Icon
          aria-hidden="true"
          strokeWidth={1.75}
          className="size-5 shrink-0 text-muted-foreground"
        />
        <span className="truncate">
          {benefit.bank === 'other' ? benefit.key : benefitName(benefit.type)}
        </span>
      </h2>
      <div className="mt-4 grid grid-cols-2 gap-4">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Saldo</p>
          <p className="mt-1 truncate text-xl font-semibold tracking-tight tabular-nums">
            <Private>{money(benefit.balance)}</Private>
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {days === 1 ? 'último dia do ciclo' : `${days} dias no ciclo`}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">
            {over ? 'Hoje passou' : 'Hoje dá'}
          </p>
          <p
            className={cn(
              'mt-1 truncate text-xl font-semibold tracking-tight tabular-nums',
              over && 'text-destructive',
            )}
          >
            <Private>{money(over ? spent - allowance : left)}</Private>
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            de <Private>{money(allowance)}</Private> · até {shortDay(until)}
          </p>
        </div>
      </div>
      {benefit.forecast && benefit.balance > 0 && (
        <Forecast forecast={benefit.forecast} today={today} />
      )}
      <div className="mt-4 flex items-center justify-between gap-4 border-t border-border/70 pt-4">
        <label htmlFor={id} className="min-w-0 text-sm">
          Contar como dinheiro
          <span className="block text-xs text-muted-foreground">
            Entra no “Ainda dá para gastar” do mês e do dia
          </span>
        </label>
        <Switch id={id} checked={counted} onCheckedChange={onCount} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" variant="glass" onClick={onBalance}>
          Informar saldo
        </Button>
        <Button size="sm" variant="glass-quiet" onClick={onDeposit}>
          <Plus />
          Registrar depósito
        </Button>
      </div>
    </section>
  );
}
