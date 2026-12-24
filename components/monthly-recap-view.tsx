'use client';

import { dateFormat } from '@/lib/intl-cache';
import { useMemo, useState, type ReactNode } from 'react';
import Decimal from 'decimal.js';
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Minus,
  PiggyBank,
  Repeat2,
  Trophy,
} from 'lucide-react';
import { AppHeader } from '@/components/app-header';
import { GroupedRow, GroupedSection, RowIcon } from '@/components/grouped-list';
import { NavigationBackButton } from '@/components/navigation-back-button';
import { CardName } from '@/components/card-name';
import { Private } from '@/components/private-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { saoDate } from '@/lib/expense-insights';
import { spentForAllowances, type AllowanceDay } from '@/lib/daily-allowance';
import type { FinancialEntry } from '@/lib/financial-tracker';
import {
  monthlyRecap,
  monthlyRecapDetails,
  recapDefaultMonth,
  shiftMonth,
} from '@/lib/monthly-recap';
import { monthLabel, monthsWithEntries } from '@/lib/period-summary';
import { calculatePortfolio, yieldOnly } from '@/lib/portfolio';
import { useSettled } from '@/lib/screen-transition';
import { useVaultData } from '@/lib/use-vault-data';
import { cn } from '@/lib/utils';
import { money } from '@/lib/money';
import { shownOn } from '@/lib/vault-visibility';

/* Retrospectiva: o mês fechado contado em blocos, do geral ao detalhe.
   Visual minimalista e monocromático (sem quadradinhos coloridos); cor só
   onde significa algo: vermelho gastou mais, verde gastou menos. */

const dayLabel = (day: string) =>
  dateFormat('pt-BR', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${day}T12:00:00Z`));

const monthName = (month: string) => monthLabel(month).split(' ')[0];

const percent = (value: number) =>
  `${Math.abs(value).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

/* Entrada curta, só opacidade e deslocamento (compositor); quem pede menos
   movimento vê o conteúdo direto. */
const ENTER =
  'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-300';

/** Barra proporcional (largura por `scaleX`, sem animar largura). */
function Bar({
  ratio,
  className = 'bg-foreground/80',
}: {
  ratio: number;
  className?: string;
}) {
  const value = Math.max(0, Math.min(1, ratio));
  return (
    <span
      aria-hidden="true"
      className="block h-1.5 w-full overflow-clip rounded-full bg-muted"
    >
      <span
        className={cn(
          'block h-full w-full origin-left rounded-full',
          className,
        )}
        style={{ transform: `scaleX(${value})` }}
      />
    </span>
  );
}

/** Variação: seta e texto; vermelho é gastar mais, verde gastar menos. */
function Change({
  value,
  children,
  className,
}: {
  value: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 font-medium',
        value > 0
          ? 'text-rose-600 dark:text-rose-400'
          : value < 0
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-muted-foreground',
        className,
      )}
    >
      {value > 0 ? (
        <ArrowUpRight aria-hidden="true" className="size-3.5" />
      ) : value < 0 ? (
        <ArrowDownRight aria-hidden="true" className="size-3.5" />
      ) : (
        <Minus aria-hidden="true" className="size-3.5" />
      )}
      {children}
    </span>
  );
}

/** Número com rótulo, para as grades de 2 a 3 colunas. */
function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate text-[17px] font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      {detail && (
        <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
          {detail}
        </p>
      )}
    </div>
  );
}

function Card({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'rounded-[22px] bg-card p-5 ring-1 ring-border/60',
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Gasto acumulado dia a dia: o mês em linha cheia, o anterior tracejado.
 * SVG simples (sem biblioteca de gráfico) e sem animação.
 */
function PaceChart({
  current,
  previous,
  days,
}: {
  current: number[];
  previous: number[] | null;
  days: number;
}) {
  const width = 320;
  const height = 120;
  const top = Math.max(...current, ...(previous ?? []), 1);
  const span = Math.max(days, previous?.length ?? 0) - 1 || 1;
  const path = (values: number[]) =>
    values
      .map(
        (value, index) =>
          `${index ? 'L' : 'M'}${((index / span) * width).toFixed(1)},${(
            height -
            (value / top) * (height - 8) -
            4
          ).toFixed(1)}`,
      )
      .join(' ');
  const last = current.length - 1;
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="h-32 w-full overflow-visible"
    >
      {[0.25, 0.5, 0.75].map((line) => (
        <line
          key={line}
          x1="0"
          x2={width}
          y1={height * line}
          y2={height * line}
          className="stroke-border"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {previous && (
        <path
          d={path(previous)}
          fill="none"
          className="stroke-muted-foreground/60"
          strokeWidth="1.5"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {current.length > 0 && (
        <path
          d={path(current)}
          fill="none"
          className="stroke-foreground"
          strokeWidth="2.25"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {last >= 0 && (
        <circle
          cx={(last / span) * width}
          cy={height - (current[last] / top) * (height - 8) - 4}
          r="3.5"
          className="fill-foreground"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

const CATEGORY_PREVIEW = 6;

export function MonthlyRecapView({
  entries,
  allowances = [],
  benefitAccounts,
}: {
  entries: FinancialEntry[];
  /** Os valores do dia do "Hoje você pode" (`daily_allowances`). */
  allowances?: AllowanceDay[];
  /** Contas de benefício: só pesam no dia em que contaram. */
  benefitAccounts?: string[];
}) {
  const today = saoDate(new Date()).slice(0, 7);
  const first = monthsWithEntries(entries).at(-1) ?? today;
  const [month, setMonth] = useState(() => recapDefaultMonth());
  // Entrada só na troca de mês: na abertura a tela já desliza (bottom-tab-bar)
  // e duas animações juntas pesam.
  const [firstMonth] = useState(month);
  const [allCategories, setAllCategories] = useState(false);
  const recap = useMemo(() => monthlyRecap(entries, month), [entries, month]);
  const details = useMemo(
    () => monthlyRecapDetails(entries, month),
    [entries, month],
  );
  // Dias no azul do mês: com o gasto dentro do valor do dia
  // (lib/daily-allowance.ts). Gasto do dia sem parcelas, como na home.
  const inTheBlue = useMemo(() => {
    const spentByDay = spentForAllowances(
      entries,
      allowances,
      new Set(benefitAccounts),
    );
    const days = allowances.filter((item) => item.day.startsWith(month));
    if (!days.length) return null;
    const blue = days.filter((item) =>
      new Decimal(spentByDay[item.day] ?? 0).lte(item.allowance),
    ).length;
    return { blue, total: days.length };
  }, [allowances, benefitAccounts, entries, month]);

  const vaultData = useVaultData();
  const { rates, loading: vaultsLoading } = vaultData;
  // O motor dos cofrinhos é pesado: espera a tela terminar de entrar.
  const settled = useSettled();
  // Só os ligados para Resumo e retrospectiva (Configurações → Cofrinhos).
  const banks = useMemo(
    () => vaultData.banks.filter((bank) => shownOn(bank, 'summary')),
    [vaultData.banks],
  );
  const vaults = useMemo(() => {
    if (!settled || !banks.length || !rates.length) return null;
    const portfolio = calculatePortfolio(banks, rates);
    const start = `${month}-01`,
      end = `${month}-31`;
    const perVault = portfolio.results
      .map(({ bank, result }) => ({
        name: bank.name,
        net: yieldOnly(result.earnings, start, end),
      }))
      .filter((item) => !item.net.isZero())
      .sort((a, b) => b.net.comparedTo(a.net));
    return {
      total: perVault.reduce((sum, item) => sum.plus(item.net), new Decimal(0)),
      list: perVault.slice(0, 4),
    };
  }, [settled, banks, rates, month]);
  const vaultsPending =
    vaultsLoading || (!settled && banks.length > 0 && rates.length > 0);

  const delta = recap.previous?.deltaPercent ?? null;
  const name = monthName(month);
  const previousName = recap.previous ? monthName(recap.previous.month) : null;
  const hasData = recap.count > 0;
  const net = new Decimal(details.net);
  const hasIncome = new Decimal(details.received).gt(0);

  const categories = allCategories
    ? details.categories
    : details.categories.slice(0, CATEGORY_PREVIEW);
  const topCategory = Number(details.categories[0]?.total ?? 0) || 1;
  const topAccount = Number(details.accounts[0]?.total ?? 0) || 1;
  const weekdayTop = Math.max(
    ...details.weekdays.map((day) => Number(day.average)),
    1,
  );
  const busiestWeekday = details.weekdays.reduce((best, day) =>
    Number(day.average) > Number(best.average) ? day : best,
  );

  const pace = details.pace;
  const paceDelta =
    pace.sameDayPrevious !== null
      ? new Decimal(pace.current[pace.sameDay - 1] ?? 0).minus(
          pace.sameDayPrevious,
        )
      : null;

  return (
    <main className="min-h-screen overflow-x-clip bg-background text-foreground">
      <AppHeader onRefresh={() => window.location.reload()} />
      <div className="app-container mx-auto max-w-2xl pt-4 pb-28 md:py-9">
        <NavigationBackButton fallback="/" className="mb-4" />
        <h1 className="text-[34px] leading-none font-bold tracking-[-0.02em]">
          Retrospectiva
        </h1>

        <div className="mt-5 flex items-center gap-2">
          <Button
            variant="glass-quiet"
            size="icon"
            className="size-11 shrink-0"
            aria-label="Mês anterior"
            disabled={month <= first}
            onClick={() => {
              setAllCategories(false);
              setMonth((value) => shiftMonth(value, -1));
            }}
          >
            <ChevronLeft />
          </Button>
          <p
            aria-live="polite"
            className="min-w-0 flex-1 truncate text-center text-[17px] font-semibold first-letter:uppercase"
          >
            {monthLabel(month)}
            {recap.partial && (
              <span className="font-normal text-muted-foreground">
                {' '}
                · até hoje
              </span>
            )}
          </p>
          <Button
            variant="glass-quiet"
            size="icon"
            className="size-11 shrink-0"
            aria-label="Próximo mês"
            disabled={month >= today}
            onClick={() => {
              setAllCategories(false);
              setMonth((value) => shiftMonth(value, 1));
            }}
          >
            <ChevronRight />
          </Button>
        </div>

        {!hasData ? (
          <p className="mt-6 rounded-[22px] bg-card p-6 text-center text-[15px] text-muted-foreground ring-1 ring-border/60">
            Nenhum gasto registrado em {name}.
          </p>
        ) : (
          <div
            key={month}
            className={cn('mt-6', month !== firstMonth && ENTER)}
          >
            {/* 1. O total e o saldo do mês. */}
            <Card>
              <p className="text-[13px] font-medium text-muted-foreground">
                Você gastou
              </p>
              <p className="mt-1 text-[40px] leading-tight font-bold tracking-tight tabular-nums">
                <Private>{money(recap.spent)}</Private>
              </p>
              <div className="mt-2 flex flex-col gap-1 text-[13px]">
                {delta !== null && (
                  <Change value={delta}>
                    {delta === 0
                      ? `O mesmo que em ${previousName}`
                      : `${percent(delta)} ${delta > 0 ? 'a mais' : 'a menos'} que em ${previousName}`}
                  </Change>
                )}
                {details.average?.deltaPercent != null && (
                  <Change value={details.average.deltaPercent}>
                    {percent(details.average.deltaPercent)}{' '}
                    {details.average.deltaPercent >= 0 ? 'acima' : 'abaixo'} da
                    média de{' '}
                    {details.average.months === 1
                      ? 'um mês'
                      : `${details.average.months} meses`}{' '}
                    (<Private>{money(details.average.spent)}</Private>)
                  </Change>
                )}
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3 border-t border-border/70 pt-4">
                <Stat
                  label="Entrou"
                  value={
                    hasIncome ? (
                      <Private>{money(details.received)}</Private>
                    ) : (
                      '—'
                    )
                  }
                />
                <Stat
                  label={net.gte(0) ? 'Sobrou' : 'Faltou'}
                  value={
                    hasIncome ? (
                      <span
                        className={
                          net.gte(0)
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        <Private>{money(net.abs().toFixed(2))}</Private>
                      </span>
                    ) : (
                      '—'
                    )
                  }
                />
                <Stat
                  label="Por dia"
                  value={<Private>{money(details.perDay)}</Private>}
                />
              </div>
            </Card>

            {/* 2. Ritmo: o acumulado contra o mês anterior. */}
            <GroupedSection title="Ritmo do mês">
              <div className="p-5">
                <p className="text-[15px] leading-snug">
                  {paceDelta && previousName ? (
                    <>
                      Até o dia {pace.sameDay}, você gastou{' '}
                      <Change value={paceDelta.toNumber()}>
                        <Private>{money(paceDelta.abs().toFixed(2))}</Private>{' '}
                        {paceDelta.gte(0) ? 'a mais' : 'a menos'}
                      </Change>{' '}
                      que em {previousName} no mesmo ponto.
                    </>
                  ) : details.busiestDay ? (
                    <>
                      O dia mais caro foi {dayLabel(details.busiestDay.day)},
                      com <Private>{money(details.busiestDay.total)}</Private>.
                    </>
                  ) : (
                    'Gasto acumulado ao longo do mês.'
                  )}
                </p>
                <div className="mt-4">
                  <PaceChart
                    current={pace.current}
                    previous={pace.previous}
                    days={pace.days}
                  />
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-muted-foreground tabular-nums">
                  <span>dia 1</span>
                  <span>dia {pace.days}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-4 rounded-full bg-foreground" />
                    <span className="first-letter:uppercase">{name}</span>
                  </span>
                  {pace.previous && previousName && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-0 w-4 border-t-[1.5px] border-dashed border-muted-foreground" />
                      <span className="first-letter:uppercase">
                        {previousName}
                      </span>
                    </span>
                  )}
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4 border-t border-border/70 pt-4 sm:grid-cols-3">
                  {details.busiestDay && (
                    <Stat
                      label="Dia mais caro"
                      value={
                        <Private>{money(details.busiestDay.total)}</Private>
                      }
                      detail={dayLabel(details.busiestDay.day)}
                    />
                  )}
                  <Stat
                    label="Dias sem gastar"
                    value={`${recap.noSpendDays} ${recap.noSpendDays === 1 ? 'dia' : 'dias'}`}
                    detail={
                      recap.noSpendStreak && recap.noSpendStreak.days > 1
                        ? `${recap.noSpendStreak.days} seguidos, até ${dayLabel(recap.noSpendStreak.end)}`
                        : undefined
                    }
                  />
                  {inTheBlue && (
                    <Stat
                      label="No azul"
                      value={`${inTheBlue.blue} de ${inTheBlue.total} dias`}
                      detail="dentro do valor do dia"
                    />
                  )}
                </div>
              </div>
            </GroupedSection>

            {/* 3. Para onde foi: todas as categorias, com a variação. */}
            <GroupedSection
              title="Para onde foi"
              footer={
                previousName ? `Setas comparam com ${previousName}.` : undefined
              }
            >
              {categories.map((category) => {
                const change = category.delta ? Number(category.delta) : null;
                return (
                  <GroupedRow
                    key={category.name}
                    title={
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate">
                          {category.name}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">
                          <Private>{money(category.total)}</Private>
                        </span>
                      </span>
                    }
                  >
                    <div className="mt-2">
                      <Bar ratio={Number(category.total) / topCategory} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-3 text-[12px] text-muted-foreground tabular-nums">
                      <span>
                        {percent(category.share)} · {category.count}{' '}
                        {category.count === 1 ? 'gasto' : 'gastos'}
                      </span>
                      {change !== null && Math.abs(change) >= 0.01 && (
                        <Change value={change}>
                          <Private>
                            {money(Math.abs(change).toFixed(2))}
                          </Private>
                        </Change>
                      )}
                    </div>
                  </GroupedRow>
                );
              })}
              {details.categories.length > CATEGORY_PREVIEW && (
                <button
                  type="button"
                  onClick={() => setAllCategories((value) => !value)}
                  className="flex min-h-12 w-full items-center justify-center text-[15px] font-medium text-sky-600 transition-colors active:bg-muted/70 dark:text-sky-400"
                >
                  {allCategories
                    ? 'Mostrar menos'
                    : `Ver todas as ${details.categories.length}`}
                </button>
              )}
            </GroupedSection>

            {/* 4. As maiores compras. */}
            {details.biggestPurchases.length > 0 && (
              <GroupedSection
                title="Maiores compras"
                footer="Parceladas contam pelo valor total."
              >
                {details.biggestPurchases.map((purchase, index) => (
                  <GroupedRow
                    key={`${purchase.description}-${purchase.day}-${index}`}
                    icon={
                      <span className="grid size-6 shrink-0 place-items-center text-[15px] font-semibold text-muted-foreground tabular-nums">
                        {index + 1}
                      </span>
                    }
                    title={
                      <span className="block truncate">
                        {purchase.description}
                      </span>
                    }
                    subtitle={
                      <>
                        {dayLabel(purchase.day)} · {purchase.category}
                        {purchase.installments &&
                          ` · em ${purchase.installments}×`}
                      </>
                    }
                    trailing={
                      <span className="shrink-0 text-[15px] font-semibold tabular-nums">
                        <Private>{money(purchase.amount)}</Private>
                      </span>
                    }
                  />
                ))}
              </GroupedSection>
            )}

            {/* 5. Onde mais comprou. */}
            {details.places.length > 1 && (
              <GroupedSection title="Onde você mais gastou">
                {details.places.map((place) => (
                  <GroupedRow
                    key={place.name}
                    title={<span className="block truncate">{place.name}</span>}
                    subtitle={`${place.count} ${place.count === 1 ? 'vez' : 'vezes'}`}
                    trailing={
                      <span className="shrink-0 text-[15px] font-semibold tabular-nums">
                        <Private>{money(place.total)}</Private>
                      </span>
                    }
                  />
                ))}
              </GroupedSection>
            )}

            {/* 6. Compromissos: parcelas e assinaturas. */}
            {(details.newInstallments.count > 0 ||
              details.oldInstallments.count > 0 ||
              details.subscriptions.count > 0) && (
              <GroupedSection
                title="Compromissos"
                footer={
                  details.newInstallments.count > 0 ? (
                    <>
                      As compras parceladas em {name} ainda vão cobrar{' '}
                      <Private>
                        {money(details.newInstallments.remaining)}
                      </Private>{' '}
                      nos próximos meses.
                    </>
                  ) : undefined
                }
              >
                {details.newInstallments.count > 0 && (
                  <GroupedRow
                    icon={<RowIcon icon={CalendarClock} />}
                    title="Parcelados novos"
                    subtitle={
                      <>
                        {details.newInstallments.count}{' '}
                        {details.newInstallments.count === 1
                          ? 'compra'
                          : 'compras'}{' '}
                        ·{' '}
                        <Private>
                          {money(details.newInstallments.monthly)}
                        </Private>{' '}
                        por mês
                      </>
                    }
                    trailing={
                      <span className="shrink-0 text-[15px] font-semibold tabular-nums">
                        <Private>
                          {money(details.newInstallments.total)}
                        </Private>
                      </span>
                    }
                  />
                )}
                {details.oldInstallments.count > 0 && (
                  <GroupedRow
                    icon={<RowIcon icon={CalendarClock} />}
                    title="Parcelas de compras antigas"
                    subtitle={`${details.oldInstallments.count} ${details.oldInstallments.count === 1 ? 'parcela' : 'parcelas'}`}
                    trailing={
                      <span className="shrink-0 text-[15px] font-semibold tabular-nums">
                        <Private>
                          {money(details.oldInstallments.total)}
                        </Private>
                      </span>
                    }
                  />
                )}
                {details.subscriptions.count > 0 && (
                  <GroupedRow
                    icon={<RowIcon icon={Repeat2} />}
                    title="Assinaturas"
                    subtitle={`${details.subscriptions.count} ${details.subscriptions.count === 1 ? 'cobrança' : 'cobranças'}`}
                    trailing={
                      <span className="shrink-0 text-[15px] font-semibold tabular-nums">
                        <Private>{money(details.subscriptions.total)}</Private>
                      </span>
                    }
                  />
                )}
              </GroupedSection>
            )}

            {/* 7. Dias da semana. */}
            <GroupedSection
              title="Dias da semana"
              footer="Média gasta em cada dia da semana do mês."
            >
              <div className="p-5">
                {details.weekend && (
                  <p className="text-[15px] leading-snug">
                    {Number(details.weekend.weekendAverage) >
                    Number(details.weekend.weekdayAverage) ? (
                      <>
                        No fim de semana você gasta mais:{' '}
                        <Private>
                          {money(details.weekend.weekendAverage)}
                        </Private>{' '}
                        por dia, contra{' '}
                        <Private>
                          {money(details.weekend.weekdayAverage)}
                        </Private>{' '}
                        nos dias úteis.
                      </>
                    ) : (
                      <>
                        Nos dias úteis você gasta mais:{' '}
                        <Private>
                          {money(details.weekend.weekdayAverage)}
                        </Private>{' '}
                        por dia, contra{' '}
                        <Private>
                          {money(details.weekend.weekendAverage)}
                        </Private>{' '}
                        no fim de semana.
                      </>
                    )}
                  </p>
                )}
                <div className="mt-4 grid h-28 grid-cols-7 items-end gap-2">
                  {details.weekdays.map((day) => (
                    <div
                      key={day.label}
                      className="flex h-full flex-col items-center justify-end gap-1.5"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'block w-full max-w-8 flex-1 origin-bottom rounded-md',
                          day === busiestWeekday
                            ? 'bg-foreground'
                            : 'bg-muted-foreground/30',
                        )}
                        style={{
                          transform: `scaleY(${Math.max(0.02, Number(day.average) / weekdayTop)})`,
                        }}
                      />
                      <span
                        className={cn(
                          'text-[11px]',
                          day === busiestWeekday
                            ? 'font-semibold text-foreground'
                            : 'text-muted-foreground',
                        )}
                      >
                        {day.label}
                      </span>
                    </div>
                  ))}
                </div>
                <ul className="sr-only">
                  {details.weekdays.map((day) => (
                    <li key={day.label}>
                      {day.label}: <Private>{money(day.average)}</Private>
                    </li>
                  ))}
                </ul>
              </div>
            </GroupedSection>

            {/* 8. Por cartão e conta. */}
            {details.accounts.length > 1 && (
              <GroupedSection title="Por cartão e conta">
                {details.accounts.map((account) => (
                  <GroupedRow
                    key={account.name}
                    title={
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate">
                          <CardName account={account.name} />
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">
                          <Private>{money(account.total)}</Private>
                        </span>
                      </span>
                    }
                  >
                    <div className="mt-2 flex items-center gap-3">
                      <Bar ratio={Number(account.total) / topAccount} />
                      <span className="w-12 shrink-0 text-right text-[12px] text-muted-foreground tabular-nums">
                        {percent(account.share)}
                      </span>
                    </div>
                  </GroupedRow>
                ))}
              </GroupedSection>
            )}

            {/* 9. Cofrinhos. */}
            <GroupedSection
              title="Cofrinhos"
              footer={vaults ? 'Rendimento líquido de IR e IOF.' : undefined}
            >
              {vaults ? (
                <>
                  <GroupedRow
                    icon={<RowIcon icon={PiggyBank} />}
                    title="Renderam no mês"
                    trailing={
                      <span className="shrink-0 text-[17px] font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                        <Private>+{money(vaults.total)}</Private>
                      </span>
                    }
                  />
                  {vaults.list.length > 1 &&
                    vaults.list.map((vault, index) => (
                      <GroupedRow
                        key={vault.name}
                        icon={
                          index === 0 ? (
                            <RowIcon icon={Trophy} />
                          ) : (
                            <span className="size-6 shrink-0" />
                          )
                        }
                        title={
                          <span className="block truncate">{vault.name}</span>
                        }
                        trailing={
                          <span className="shrink-0 text-[15px] tabular-nums">
                            <Private>{money(vault.net)}</Private>
                          </span>
                        }
                      />
                    ))}
                </>
              ) : vaultsPending ? (
                <GroupedRow
                  icon={<RowIcon icon={PiggyBank} />}
                  title="Renderam no mês"
                  trailing={<Skeleton className="h-5 w-24" />}
                />
              ) : (
                <GroupedRow
                  icon={<RowIcon icon={PiggyBank} />}
                  title={
                    <span className="text-muted-foreground">
                      Sem cofrinhos para mostrar.
                    </span>
                  }
                />
              )}
            </GroupedSection>
          </div>
        )}
      </div>
    </main>
  );
}
