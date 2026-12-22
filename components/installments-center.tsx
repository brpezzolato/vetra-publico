'use client';

import { useMemo, useState } from 'react';
import Decimal from 'decimal.js';
import { useRouter } from 'next/navigation';
import { AppHeader } from '@/components/app-header';
import { NavigationBackButton } from '@/components/navigation-back-button';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { Private } from '@/components/private-value';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { monthLabel } from '@/lib/financial-visualizations';
import {
  markKey,
  scheduleFromParts,
  type InstallmentMonth,
  type InstallmentPart,
  type RawInstallmentPart,
} from '@/lib/installments';
import { createClient } from '@/lib/supabase/client';
import { money } from '@/lib/money';
import { resolvePaymentMethod, type PaymentCard } from '@/lib/payment-cards';
import { monthLabel as monthName } from '@/lib/period-summary';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';

/** O que ainda falta pagar no mês. */
const left = (month: { total: string; paid: string }) =>
  new Decimal(month.total).minus(month.paid).toFixed(2);

/* /parcelamentos (lib/installments.ts): o total que falta, uma linha do
   tempo com uma barra por mês (toque escolhe o mês), as parcelas do mês
   escolhido e as compras com o quanto já foi pago. Barras em HTML, sem
   biblioteca de gráfico: o clique numa barra do recharts desenhava um
   quadrado branco de foco em volta do gráfico (09/12/2026). */

const short = (month: string) => monthLabel(month);
const year = (month: string) => `’${month.slice(2, 4)}`;

export function InstallmentsCenter({
  parts,
  marks: initialMarks,
  userId,
  cards,
  error,
}: {
  parts: RawInstallmentPart[];
  marks: string[];
  userId: string;
  cards: PaymentCard[];
  error: string;
}) {
  const router = useRouter();
  // As marcações vivem aqui: tocar muda a tela na hora e grava por trás.
  const [marks, setMarks] = useState(() => new Set(initialMarks));
  const { months, plans, outsideMonths, total, outsideTotal } = useMemo(
    () => scheduleFromParts(parts, marks),
    [parts, marks],
  );
  const [selected, setSelected] = useState(months[0]?.month ?? '');
  const [outsideSelected, setOutsideSelected] = useState(
    outsideMonths[0]?.month ?? '',
  );
  const supabase = useMemo(() => createClient(), []);
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  const [failure, setFailure] = useState('');
  // Marcar/desmarcar como paga (`installment_marks`): a tela muda na hora
  // (otimista) e a gravação vai por trás; se falhar, volta e avisa. Antes
  // cada toque confirmava a sessão, gravava e recarregava a página inteira
  // com todas as faturas, e levava segundos (09/12/2026).
  async function toggle(plan: string, number: number, paid: boolean) {
    const key = markKey(plan, number);
    const apply = (on: boolean) =>
      setMarks((current) => {
        const next = new Set(current);
        if (on) next.add(key);
        else next.delete(key);
        return next;
      });
    apply(paid);
    setFailure('');
    setSaving((current) => new Set(current).add(key));
    const { error: saveError } = paid
      ? await supabase
          .from('installment_marks')
          .upsert({ user_id: userId, plan, number })
      : await supabase
          .from('installment_marks')
          .delete()
          .eq('plan', plan)
          .eq('number', number);
    setSaving((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });
    if (saveError) {
      apply(!paid);
      setFailure('Não foi possível salvar. Tente de novo.');
    }
  }
  const month = months.find((item) => item.month === selected) ?? months[0];
  const outsideMonth =
    outsideMonths.find((item) => item.month === outsideSelected) ??
    outsideMonths[0];
  const bank = (account: string) => resolvePaymentMethod(account, cards);
  // A próxima fatura com parcela a pagar (a de janeiro pode já estar paga).
  const next =
    months.find((item) => new Decimal(item.total).gt(item.paid)) ?? months[0];
  // O último mês com parcela dele (um mês só de fora das contas não conta).
  const last = months.findLast((item) => new Decimal(item.total).gt(0));

  return (
    <main className="min-h-dvh overflow-x-clip bg-background pb-[max(2rem,env(safe-area-inset-bottom))]">
      <AppHeader onRefresh={() => router.refresh()} />
      <div className="app-container min-w-0 max-w-3xl py-6 md:py-9">
        <NavigationBackButton className="mb-5" />

        <header>
          <p className="text-[11px] font-medium uppercase tracking-[.16em] text-muted-foreground">
            Parcelamentos
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">
            O que falta pagar
          </h1>
        </header>

        {error && (
          <p className="mt-5 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm">
            Não foi possível carregar todas as faturas.
          </p>
        )}

        {!plans.length && !outsideMonths.length ? (
          <section className="mt-6 rounded-3xl border bg-card p-6 text-center">
            <p className="font-medium">Nenhuma parcela pela frente</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Quando uma compra parcelada chegar nas faturas, ela aparece aqui.
            </p>
          </section>
        ) : (
          <>
            {plans.length > 0 && (
              <>
                {/* Resumo: o total e os três números que importam. */}
                <section className="mt-6 rounded-3xl border bg-card p-5 md:p-6">
                  <p className="text-xs text-muted-foreground">Falta pagar</p>
                  <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">
                    <Private>{money(total)}</Private>
                  </p>
                  <dl className="mt-5 grid grid-cols-3 gap-3 border-t pt-4">
                    <div className="min-w-0">
                      <dt className="text-[11px] text-muted-foreground">
                        Próxima fatura
                      </dt>
                      <dd className="mt-0.5 truncate text-sm font-medium tabular-nums">
                        <Private>{money(left(next!))}</Private>
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] text-muted-foreground">
                        Compras
                      </dt>
                      <dd className="mt-0.5 text-sm font-medium tabular-nums">
                        {plans.length}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] text-muted-foreground">
                        Termina em
                      </dt>
                      <dd className="mt-0.5 text-sm font-medium first-letter:uppercase">
                        {short(last!.month)} {year(last!.month)}
                      </dd>
                    </div>
                  </dl>
                </section>

                <MonthBars
                  months={months}
                  selected={month?.month}
                  onSelect={setSelected}
                />

                {/* O mês escolhido: as parcelas que vencem nele. */}
                {month && (
                  <MonthParts
                    month={month}
                    failure={failure}
                    saving={saving}
                    bank={bank}
                    onToggle={toggle}
                  />
                )}

                {/* As compras: quanto já foi pago e quanto falta. */}
                <section className="mt-6">
                  <h2 className="px-1 text-sm font-medium">
                    Compras parceladas
                  </h2>
                  <ul className="mt-2 divide-y divide-border/50 rounded-3xl border bg-card px-3 md:px-4">
                    {plans.map((plan) => {
                      const paid = plan.of - plan.remaining;
                      return (
                        <li key={plan.id} className="py-3.5">
                          <div className="flex items-center gap-3.5">
                            <PaymentCardIcon bankId={bank(plan.account)} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium">
                                {plan.description}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                <Private>{money(plan.amount)}</Private> por mês
                                · até {short(plan.lastMonth)}{' '}
                                {year(plan.lastMonth)}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="text-sm font-medium tabular-nums">
                                <Private>{money(plan.remainingTotal)}</Private>
                              </p>
                              <p className="text-xs text-muted-foreground">
                                falta{plan.remaining === 1 ? '' : 'm'}{' '}
                                {plan.remaining}
                              </p>
                            </div>
                          </div>
                          {/* Pagas × total: um segmento por parcela. */}
                          <div
                            aria-hidden="true"
                            className="mt-3 flex gap-0.5 pl-[4.375rem]"
                          >
                            {Array.from({ length: plan.of }, (_, index) => (
                              <span
                                key={index}
                                className={cn(
                                  'h-1.5 flex-1 rounded-full',
                                  index < paid
                                    ? 'bg-[#2a78d6] dark:bg-[#3987e5]'
                                    : 'bg-foreground/12',
                                )}
                              />
                            ))}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </>
            )}

            {/* Fora das contas: seção própria, com os meses e o "Marcar paga"
                delas; não somam no que falta pagar. */}
            {outsideMonths.length > 0 && (
              <section className="mt-8">
                <div className="flex items-baseline justify-between gap-3 px-1">
                  <h2 className="text-base font-semibold">Fora das contas</h2>
                  {/* O que ainda falta delas, sem as marcadas como pagas. */}
                  <p className="text-sm font-medium tabular-nums">
                    <Private>{money(outsideTotal)}</Private>
                  </p>
                </div>
                <p className="mt-0.5 px-1 text-xs text-muted-foreground">
                  Continuam na fatura, mas não entram no que falta pagar.
                </p>
                <MonthBars
                  months={outsideMonths}
                  selected={outsideMonth?.month}
                  onSelect={setOutsideSelected}
                />
                {outsideMonth && (
                  <MonthParts
                    month={outsideMonth}
                    failure={failure}
                    saving={saving}
                    bank={bank}
                    onToggle={toggle}
                  />
                )}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}

/**
 * Uma parcela do mês, com o "Marcar paga" e a sugestão quando o app viu um
 * pagamento que parece ser dela. Vale também para as fora das contas: elas ficam apagadas, com o selo, e não somam.
 */
function PartRow({
  part,
  bankId,
  busy,
  onToggle,
}: {
  part: InstallmentPart;
  bankId: ReturnType<typeof resolvePaymentMethod>;
  busy: boolean;
  onToggle: (paid: boolean) => void;
}) {
  const outside = !!part.outside;
  return (
    <li className="py-3">
      <div className="flex items-center gap-3.5">
        <span className={cn(outside && 'opacity-50')}>
          <PaymentCardIcon bankId={bankId} />
        </span>
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              'truncate text-sm font-medium',
              outside && 'text-muted-foreground',
            )}
          >
            {part.description}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {outside && <span className="font-medium">Fora das contas · </span>}
            Parcela {part.number} de {part.of}
            {part.paid && (
              <span className="ml-1.5 inline-flex items-center gap-0.5 font-medium text-foreground">
                <Check aria-hidden="true" className="size-3" />
                Paga
              </span>
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <p
            className={cn(
              'text-sm tabular-nums',
              (part.paid || outside) && 'text-muted-foreground',
              part.paid && 'line-through',
            )}
          >
            <Private>{money(part.amount)}</Private>
          </p>
          <Button
            size="xs"
            variant={part.paid ? 'ghost' : 'glass-quiet'}
            disabled={busy}
            onClick={() => onToggle(!part.paid)}
          >
            {part.paid ? 'Desfazer' : 'Marcar paga'}
          </Button>
        </div>
      </div>
      {/* Só sugestão: quem marca é ele. */}
      {part.suggested && (
        <div className="mt-2.5 ml-[4.375rem] flex items-center gap-3 rounded-2xl bg-muted/60 px-3 py-2.5">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">
            Vi um pagamento nesta fatura que parece cobrir esta parcela. Ela já
            está paga?
          </p>
          <Button
            size="xs"
            variant="glass"
            disabled={busy}
            onClick={() => onToggle(true)}
          >
            Sim, marcar
          </Button>
        </div>
      )}
    </li>
  );
}

/** Linha do tempo: uma barra por mês; a escolhida em destaque. */
function MonthBars({
  months,
  selected,
  onSelect,
}: {
  months: InstallmentMonth[];
  selected: string | undefined;
  onSelect: (month: string) => void;
}) {
  const top = Decimal.max(1, ...months.map((item) => item.total));
  return (
    <section className="mt-6 rounded-3xl border bg-card pt-5 pb-3">
      <h2 className="px-5 text-sm font-medium md:px-6">Mês a mês</h2>
      <ScrollArea orientation="horizontal" className="mt-3">
        {/* Sem scroll-bleed: dentro do cartão sem padding lateral ele
            empurrava as pontas para cima da borda (09/12/2026). */}
        <div className="flex w-max min-w-full items-end gap-2 px-4 md:px-5">
          {months.map((item) => {
            const active = item.month === selected;
            const height = new Decimal(item.total)
              .div(top)
              .times(100)
              .toNumber();
            const paidShare = new Decimal(item.paid)
              .div(Decimal.max(item.total, '0.01'))
              .times(100)
              .toNumber();
            const done = paidShare >= 100;
            return (
              <Button
                key={item.month}
                variant="ghost"
                aria-pressed={active}
                aria-label={monthName(item.month)}
                onClick={() => onSelect(item.month)}
                className="flex h-auto min-w-16 flex-1 flex-col items-center gap-1.5 rounded-2xl px-1 py-2 hover:bg-muted/60 focus-visible:ring-2"
              >
                <span
                  className={cn(
                    'text-[11px] tabular-nums transition-colors',
                    active
                      ? 'font-semibold text-foreground'
                      : 'text-muted-foreground',
                  )}
                >
                  {done ? (
                    'pago'
                  ) : (
                    <Private>
                      {money(left(item)).replace(/^R\$\s*/u, '')}
                    </Private>
                  )}
                </span>
                <span className="flex h-28 w-full items-end justify-center">
                  {/* Embaixo o que já foi pago (verde), em cima o que falta. */}
                  <span
                    className={cn(
                      'flex w-7 flex-col justify-end overflow-hidden rounded-lg transition-[background-color,height] duration-300',
                      active
                        ? 'bg-[#2a78d6] dark:bg-[#3987e5]'
                        : 'bg-foreground/15',
                    )}
                    style={{ height: `${Math.max(6, height)}%` }}
                  >
                    {paidShare > 0 && (
                      <span
                        className={cn(
                          'w-full',
                          active ? 'bg-emerald-500' : 'bg-emerald-500/45',
                        )}
                        style={{ height: `${paidShare}%` }}
                      />
                    )}
                  </span>
                </span>
                <span
                  className={cn(
                    'text-xs',
                    active
                      ? 'font-medium text-foreground'
                      : 'text-muted-foreground',
                  )}
                >
                  {short(item.month)}
                  <span className="ml-0.5 opacity-60">{year(item.month)}</span>
                </span>
              </Button>
            );
          })}
        </div>
      </ScrollArea>
    </section>
  );
}

/** As parcelas do mês escolhido, com o total, o já pago e o "Marcar paga". */
function MonthParts({
  month,
  failure,
  saving,
  bank,
  onToggle,
}: {
  month: InstallmentMonth;
  failure: string;
  saving: Set<string>;
  bank: (account: string) => ReturnType<typeof resolvePaymentMethod>;
  onToggle: (plan: string, number: number, paid: boolean) => Promise<void>;
}) {
  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 className="text-sm font-medium first-letter:uppercase">
          {monthName(month.month)}
        </h2>
        <p className="text-sm font-medium tabular-nums">
          <Private>{money(month.total)}</Private>
        </p>
      </div>
      {new Decimal(month.paid).gt(0) && (
        <p className="mt-0.5 px-1 text-xs text-muted-foreground">
          <span className="text-emerald-600 dark:text-emerald-400">
            <Private>{money(month.paid)}</Private> já pago
          </span>
          {' · '}falta <Private>{money(left(month))}</Private>
        </p>
      )}
      {failure && (
        <p role="alert" className="mt-2 px-1 text-xs text-destructive">
          {failure}
        </p>
      )}
      <ul className="mt-2 divide-y divide-border/50 rounded-3xl border bg-card px-3 md:px-4">
        {month.parts.map((part) => {
          const key = markKey(part.plan, part.number);
          return (
            <PartRow
              key={key}
              part={part}
              bankId={bank(part.account)}
              busy={saving.has(key)}
              onToggle={(paid) => void onToggle(part.plan, part.number, paid)}
            />
          );
        })}
      </ul>
    </section>
  );
}
