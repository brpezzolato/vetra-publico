import { Skeleton } from '@/components/ui/skeleton';

/** Últimos gastos: título, data e as linhas com o logo do banco. */
function SpendingRows() {
  return (
    <>
      <div className="flex items-center justify-between gap-3 px-5 pt-5 md:px-6 md:pt-6">
        <div>
          <h2 className="text-lg leading-6 font-semibold">Últimos gastos</h2>
          <Skeleton className="mt-2 h-3 w-40" />
        </div>
        <Skeleton className="size-9 rounded-full" />
      </div>
      <div className="px-3 pt-1 pb-3 md:px-4">
        <Skeleton className="mx-2 mt-4 mb-1 h-2.5 w-12" />
        <div className="divide-y divide-border/50">
          {[0, 1, 2, 3, 4].map((item) => (
            <div key={item} className="flex items-center gap-3.5 px-2 py-3">
              <Skeleton className="size-9 shrink-0 rounded-[10px]" />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-3.5 w-32 max-w-full" />
                <Skeleton className="mt-1.5 h-3 w-24 max-w-full" />
              </div>
              <Skeleton className="h-4 w-16 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

/** Abas da home em pílula com a aba Gastos aberta (finance-overview.tsx). */
export function FinanceOverviewDataSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando informações financeiras"
      className="min-w-0"
    >
      <div className="relative grid h-12 grid-cols-4 rounded-full bg-muted/70 p-1">
        <Skeleton className="rounded-full bg-foreground/15" />
        {['Semana', 'Cofrinhos', 'Parcelas'].map((label) => (
          <span
            key={label}
            className="grid place-items-center text-sm text-muted-foreground"
          >
            {label}
          </span>
        ))}
      </div>
      <div className="mt-3 rounded-3xl border bg-card">
        <SpendingRows />
      </div>
    </div>
  );
}

/** Cartão do mês da home (account-balances.tsx), com o mesmo desenho, para a
 * home não pular. */
export function HomeBalancesSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="min-w-0 rounded-3xl border bg-card px-5 py-4 shadow-xs"
    >
      <div className="flex h-8 items-center justify-between">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="size-5 rounded-md" />
      </div>
      <Skeleton className="h-9 w-44" />
      <Skeleton className="mt-3 h-2 w-full rounded-full" />
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5">
        {['w-24', 'w-28', 'w-24'].map((width, index) => (
          <span key={index} className="flex h-[16.5px] items-center">
            <Skeleton className={`h-2.5 ${width}`} />
          </span>
        ))}
      </div>
      <div className="mt-4 flex w-0 min-w-full gap-2 overflow-hidden py-0.5">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-12 w-36 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="mt-4 border-t border-border/70 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Skeleton className="my-0.5 h-3 w-32" />
            <Skeleton className="mt-2.5 h-6 w-28" />
          </div>
          <Skeleton className="h-6 w-14 rounded-full" />
        </div>
        <Skeleton className="mt-3 h-2 w-full rounded-full" />
        <div className="mt-2 flex justify-between gap-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-28" />
        </div>
      </div>
    </div>
  );
}

function SpendingCard() {
  return (
    <div className="rounded-3xl border bg-card">
      <SpendingRows />
    </div>
  );
}

function HeadedCard({ rows, bars }: { rows: number; bars?: boolean }) {
  return (
    <div className="rounded-3xl border bg-card p-5 md:p-6">
      <Skeleton className="h-4 w-36" />
      <Skeleton className="mt-3 h-8 w-44" />
      <div className="mt-5 space-y-4">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index}>
            <div className="flex items-center gap-3">
              {!bars && <Skeleton className="size-9 shrink-0 rounded-full" />}
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="ml-auto h-3.5 w-16" />
            </div>
            {bars && <Skeleton className="mt-2 h-1.5 rounded-full" />}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Home no desktop: à esquerda gastos e cofrinhos; à direita a semana e os
 * parcelamentos. */
export function HomeDesktopSkeleton({ side }: { side: 'left' | 'right' }) {
  return side === 'left' ? (
    <>
      <SpendingCard />
      <HeadedCard rows={3} />
    </>
  ) : (
    <>
      <HeadedCard rows={3} bars />
      <HeadedCard rows={4} />
    </>
  );
}
