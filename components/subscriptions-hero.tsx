'use client';

import { CircleAlert, CircleCheck, Clock, PiggyBank } from 'lucide-react';
import { SubscriptionsShortfall } from '@/components/subscriptions-shortfall';
import { CardName } from '@/components/card-name';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { Private } from '@/components/private-value';
import { money } from '@/lib/money';
import { resolveCardBank, type PaymentCard } from '@/lib/payment-cards';
import type { SubscriptionBoard } from '@/lib/subscription-board';

/* O topo de /assinaturas: o anel do mês (quantas das suas já caíram) e, ao
   lado, quanto deixar reservado em cada cartão até o fim do mês. */

const monthName = (month: string) =>
  new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' }).format(
    new Date(`${month}-15T12:00:00Z`),
  );

export function SubscriptionsHero({
  board,
  cards,
}: {
  board: SubscriptionBoard;
  cards: PaymentCard[];
}) {
  const { month } = board;
  // "Pagas" só as que o banco mostrou; as que passaram sem cobrança vinculada
  // ficam à parte, para o anel não dizer que pagou o que não se viu.
  const paid = month.paid.filter((entry) => entry.state === 'paid').length;
  const passed = month.paid.length - paid;
  const late = month.pending.filter((entry) => entry.state === 'late').length;
  const total = month.paid.length + month.pending.length;
  const left = board.reserve.filter((row) => row.count > 0);
  const settled = board.reserve.filter((row) => row.count === 0);

  return (
    <section
      aria-label="Resumo do mês"
      className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]"
    >
      <div className="rounded-3xl border bg-card p-5 shadow-sm md:p-6">
        <p className="text-sm font-semibold first-letter:uppercase">
          {monthName(month.month)}
        </p>
        <div className="mt-4 flex items-center gap-5 md:gap-7">
          <Ring paid={paid} passed={passed} late={late} total={total} />
          <dl className="min-w-0 flex-1 space-y-4">
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                <CircleCheck className="size-3.5" /> {paid} paga
                {paid === 1 ? '' : 's'}
              </dt>
              <dd className="mt-0.5 text-xl font-semibold tabular-nums md:text-2xl">
                <Private>{money(month.paidTotal)}</Private>
              </dd>
              {passed > 0 && (
                <dd className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                  + {passed} sem cobrança vinculada
                </dd>
              )}
            </div>
            <div>
              <dt
                className={`flex items-center gap-1.5 text-xs ${late ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground'}`}
              >
                {late ? (
                  <CircleAlert className="size-3.5" />
                ) : (
                  <Clock className="size-3.5" />
                )}
                {`${month.pending.length} falta${month.pending.length === 1 ? '' : 'm'}`}
                {late > 0 && ` · ${late} atrasada${late > 1 ? 's' : ''}`}
              </dt>
              <dd className="mt-0.5 text-xl font-semibold tabular-nums md:text-2xl">
                <Private>{money(month.pendingTotal)}</Private>
              </dd>
            </div>
          </dl>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t pt-4">
          <div>
            <dt className="text-xs text-muted-foreground">
              Compromisso mensal
            </dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums">
              <Private>{money(board.monthlyTotal)}</Private>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Projeção anual</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums">
              <Private>{money(board.annualTotal)}</Private>
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-[11px] text-muted-foreground">
          Só o que você paga. As de outra pessoa ficam fora das contas.
        </p>
      </div>

      <div className="rounded-3xl border bg-card p-5 shadow-sm md:p-6">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <PiggyBank className="size-4 text-muted-foreground" /> Reservar até o
          fim do mês
        </p>
        <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">
          <Private>{money(month.pendingTotal)}</Private>
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {month.pending.length
            ? `${month.pending.length} cobrança${month.pending.length > 1 ? 's ainda vão' : ' ainda vai'} cair. Por cartão:`
            : total
              ? 'Tudo o que é seu já caiu neste mês.'
              : 'Nenhuma cobrança sua neste mês.'}
        </p>
        <SubscriptionsShortfall />
        {board.reserve.length > 0 && (
          <ul className="mt-4 space-y-2.5">
            {left.map((row) => (
              <li key={row.account} className="flex items-center gap-3">
                <PaymentCardIcon bankId={resolveCardBank(row.account, cards)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    <CardName account={row.account} />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {row.count} a pagar · <Private>{money(row.all)}</Private> no
                    mês
                  </p>
                </div>
                <p className="shrink-0 text-base font-semibold tabular-nums">
                  <Private>{money(row.left)}</Private>
                </p>
              </li>
            ))}
            {settled.map((row) => (
              <li
                key={row.account}
                className="flex items-center gap-3 opacity-60"
              >
                <PaymentCardIcon bankId={resolveCardBank(row.account, cards)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    <CardName account={row.account} />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Tudo pago · <Private>{money(row.all)}</Private> no mês
                  </p>
                </div>
                <CircleCheck
                  aria-label="Tudo pago"
                  className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** Anel do mês: verde o que caiu, âmbar o que atrasou, trilho o que falta. */
function Ring({
  paid,
  passed,
  late,
  total,
}: {
  paid: number;
  passed: number;
  late: number;
  total: number;
}) {
  const radius = 52;
  const length = 2 * Math.PI * radius;
  const paidLength = total ? (paid / total) * length : 0;
  const passedLength = total ? (passed / total) * length : 0;
  const lateLength = total ? (late / total) * length : 0;
  const label = total
    ? `${paid} de ${total} assinaturas pagas neste mês`
    : 'Nenhuma cobrança sua neste mês';
  return (
    <div className="relative size-32 shrink-0 md:size-36">
      <span className="sr-only">{label}</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 120 120"
        className="size-full -rotate-90"
      >
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          strokeWidth="10"
          className="stroke-muted"
        />
        {lateLength > 0 && (
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${lateLength} ${length}`}
            strokeDashoffset={-(paidLength + passedLength)}
            className="stroke-amber-500"
          />
        )}
        {passedLength > 0 && (
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            strokeWidth="10"
            strokeDasharray={`${passedLength} ${length}`}
            strokeDashoffset={-paidLength}
            className="stroke-muted-foreground/40"
          />
        )}
        {paidLength > 0 && (
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${paidLength} ${length}`}
            className="stroke-emerald-500 transition-[stroke-dasharray] duration-500"
          />
        )}
      </svg>
      <div
        aria-hidden="true"
        className="absolute inset-0 grid place-content-center text-center"
      >
        <p className="text-3xl leading-none font-semibold tabular-nums md:text-4xl">
          {paid}
          <span className="text-base font-normal text-muted-foreground">
            /{total}
          </span>
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {total ? 'pagas' : 'sem cobrança'}
        </p>
      </div>
    </div>
  );
}
