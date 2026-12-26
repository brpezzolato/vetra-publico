import {
  FinanceOverviewDataSkeleton,
  HomeBalancesSkeleton,
  HomeDesktopSkeleton,
} from '@/components/data-skeletons';
import { GroupedRow, GroupedSection } from '@/components/grouped-list';
import { NavigationBackButton } from '@/components/navigation-back-button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/* O esqueleto de cada tela, bloco a bloco, com as medidas da tela de verdade
   (Gastos, Resumo e Assinaturas ficam em route-skeleton.tsx). Título e texto
   que não dependem de dado já vêm escritos: só o que carrega fica cinza.
   Mudou o layout de uma tela, mude o esqueleto dela aqui. */

const LIST = [0, 1, 2, 3, 4, 5, 6, 7];

/** A caixa da página. */
function Page({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando"
      className={cn('app-container min-w-0', className)}
    >
      {children}
    </div>
  );
}

/** Um texto que ainda não chegou: a barra fica centrada na altura da linha,
 * para o bloco ter a altura exata do texto. */
export function Text({
  line,
  bar = 'h-3',
  width,
  className,
}: {
  line: string;
  bar?: string;
  width: string;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center', line, className)}>
      <Skeleton className={cn('max-w-full', bar, width)} />
    </div>
  );
}

/** O lugar do logo do banco. */
function BankMark() {
  return <Skeleton className="size-9 shrink-0 rounded-[10px]" />;
}

/** Pílulas de filtro: a primeira é a ligada. */
function Pills({ widths, height }: { widths: string[]; height: string }) {
  return widths.map((width, index) => (
    <Skeleton
      key={index}
      className={cn(
        'shrink-0 rounded-full',
        height,
        width,
        index === 0 && 'bg-foreground/15',
      )}
    />
  ));
}

function BigTitle({ children }: { children: string }) {
  return (
    <h1 className="mt-4 text-[34px] leading-none font-bold tracking-tight">
      {children}
    </h1>
  );
}

/** Home: saudação, cartão do mês e as abas; no desktop, as duas colunas. */
export function HomeSkeleton() {
  return (
    <Page className="pt-6 pb-10 md:pt-9">
      <div className="mb-4 md:mb-6">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          Bem-vindo
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Seus gastos sob controle. Seus cofrinhos acompanhados.
        </p>
      </div>
      <div className="space-y-7 lg:hidden">
        <HomeBalancesSkeleton />
        <FinanceOverviewDataSkeleton />
      </div>
      <div className="hidden grid-cols-2 items-start gap-6 lg:grid">
        <div className="grid min-w-0 gap-6">
          <HomeBalancesSkeleton />
          <HomeDesktopSkeleton side="left" />
        </div>
        <div className="grid min-w-0 gap-6">
          <HomeDesktopSkeleton side="right" />
        </div>
      </div>
    </Page>
  );
}

/** Faturas: total, uma linha por fatura, as barras por mês e as compras. */
export function InvoicesSkeleton() {
  const bars = ['h-20', 'h-9', 'h-7', 'h-7', 'h-5', 'h-4'];
  return (
    <Page className="max-w-3xl py-6 md:py-9">
      <NavigationBackButton />
      <section className="mt-5 mb-7">
        <p className="text-[0.9375rem] text-muted-foreground">Faturas atuais</p>
        <Text line="mt-0.5 h-[50px]" bar="h-9" width="w-52" />
        <Text line="mt-0.5 h-5" width="w-44" />
      </section>
      <div className="grid grid-cols-1 gap-9">
        <section className="divide-y border-y">
          {LIST.slice(0, 3).map((key) => (
            <div
              key={key}
              className="flex min-h-[4.75rem] items-center gap-3.5"
            >
              <BankMark />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="mt-2 h-3 w-36 max-w-full" />
              </div>
              <div className="flex flex-col items-end">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="mt-2 h-3 w-24" />
              </div>
            </div>
          ))}
        </section>
        <section>
          <h2 className="text-[0.9375rem] font-semibold">
            Quanto vence em cada mês
          </h2>
          <div className="mt-4 grid auto-cols-[minmax(0,5rem)] grid-flow-col gap-2.5">
            {bars.map((height, index) => (
              <div key={index} className="grid justify-items-center">
                <div className="flex h-24 w-full items-end">
                  <Skeleton className={cn('w-full rounded-lg', height)} />
                </div>
                <Text line="mt-2 h-4" bar="h-2.5" width="w-8" />
                <Text line="mt-0.5 h-4" bar="h-2.5" width="w-6" />
              </div>
            ))}
          </div>
        </section>
        <section>
          <h2 className="text-[0.9375rem] font-semibold">Últimas compras</h2>
          <div className="mt-1 divide-y divide-border/60">
            {LIST.slice(0, 5).map((key) => (
              <div key={key} className="flex h-[69px] items-center gap-3.5">
                <BankMark />
                <div className="min-w-0 flex-1">
                  <Skeleton className="h-4 w-32 max-w-full" />
                  <Skeleton className="mt-2 h-3 w-28 max-w-full" />
                </div>
                <Skeleton className="h-4 w-16 shrink-0" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </Page>
  );
}

/** Miolo de Cofrinhos e do cofrinho aberto: patrimônio, carrossel, a evolução
 * em barras e os ganhos. Usado também enquanto a própria tela busca os dados
 * (vetra-dashboard.tsx). */
export function VaultsDataSkeleton() {
  const bars = ['h-[60%]', 'h-[64%]', 'h-[70%]', 'h-[74%]', 'h-[82%]'];
  return (
    <div aria-busy="true" aria-label="Carregando os cofrinhos">
      <p className="mb-5 text-sm text-muted-foreground">Início</p>
      <section className="mb-7">
        <Text line="mb-2 h-4" width="w-44" />
        <Text line="h-9 md:h-10" bar="h-8" width="w-48" />
        <Text line="mt-1 h-5" width="w-52" />
      </section>
      <div className="-mr-4 mb-7 flex md:mr-0 gap-2 overflow-x-clip py-1">
        {LIST.slice(0, 4).map((key) => (
          <div
            key={key}
            className="flex h-[104px] w-[244px] shrink-0 items-center gap-3 rounded-2xl border bg-card p-4 md:w-auto md:flex-1"
          >
            <Skeleton className="size-10 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="mt-2 h-3.5 w-24" />
              <Skeleton className="mt-2.5 h-4 w-28 max-w-full" />
            </div>
            <Skeleton className="size-4 shrink-0" />
          </div>
        ))}
      </div>
      {/* A evolução tem fundo próprio (bg-hero): o cinza vem da cor dele. */}
      <section className="mb-7 rounded-3xl bg-hero p-5 sm:p-6 md:p-8">
        <Skeleton className="my-0.5 h-3 w-36 bg-hero-foreground/15" />
        <Skeleton className="mt-3 h-8 w-32 bg-hero-foreground/15" />
        <Skeleton className="mt-3 h-3.5 w-64 max-w-full bg-hero-foreground/15" />
        <div className="mt-6 grid grid-cols-7 items-end gap-2 md:grid-cols-14 md:gap-3">
          {Array.from({ length: 14 }, (_, index) => (
            <div
              key={index}
              className={cn('grid gap-2', index > 6 && 'hidden md:grid')}
            >
              <div className="flex h-28 items-end md:h-40">
                <Skeleton
                  className={cn(
                    'w-full rounded-t-md rounded-b-none bg-hero-foreground/15',
                    bars[Math.min(index >> 1, 4)],
                  )}
                />
              </div>
              <Skeleton className="mx-auto my-[3px] h-2 w-6 bg-hero-foreground/15" />
            </div>
          ))}
        </div>
      </section>
      <section className="mb-6 rounded-2xl border border-border/60 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <Text line="h-5" width="w-40" />
          <Text line="h-5" bar="h-3.5" width="w-20" />
        </div>
        <div className="mt-1 divide-y divide-border/40">
          {LIST.slice(0, 7).map((key) => (
            <div
              key={key}
              className="flex h-[29px] items-center justify-between"
            >
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-3 w-14" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function VaultsSkeleton() {
  return (
    <Page className="pt-6 pb-10 md:pt-9">
      <VaultsDataSkeleton />
    </Page>
  );
}

/** Os dois cartões de "Dá para pagar as faturas?": a conta com o aporte, e as
 * faturas. Usado também dentro da tela (vault-coverage.tsx). */
export function CoverageDataSkeleton() {
  const pair = (label: string) => (
    <div className="flex h-5 items-center justify-between">
      <Skeleton className={cn('h-3.5', label)} />
      <Skeleton className="h-3.5 w-20" />
    </div>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
      <div className="grid min-w-0 gap-4">
        <section className="rounded-3xl border bg-card p-5 md:p-6">
          <Text line="h-5" bar="h-3.5" width="w-24" />
          <Text line="mt-1 h-10 md:h-12" bar="h-9" width="w-52" />
          <div className="mt-5 flex h-4 items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Cobertura das faturas
            </p>
            <Skeleton className="h-3 w-8" />
          </div>
          <Skeleton className="mt-2 h-2.5 rounded-full" />
          <div className="mt-5 grid gap-2 border-t pt-4">
            {pair('w-32')}
            {pair('w-24')}
            <div className="border-t pt-2">{pair('w-12')}</div>
          </div>
        </section>
        <section className="rounded-3xl border bg-card p-5 md:p-6">
          <h2 className="font-semibold">Simular um aporte</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Quanto você vai colocar no cofrinho antes de pagar.
          </p>
          <Skeleton className="mt-4 h-12 rounded-full" />
          <div className="mt-3 flex flex-wrap gap-2">
            {['w-[84px]', 'w-[87px]', 'w-[96px]'].map((width) => (
              <Skeleton key={width} className={cn('h-8 rounded-full', width)} />
            ))}
          </div>
        </section>
      </div>
      <section className="min-w-0 rounded-3xl border bg-card p-5 md:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Faturas</h2>
          <Skeleton className="h-3.5 w-20" />
        </div>
        <div className="mt-3 flex h-10 items-center justify-between rounded-2xl bg-muted/60 px-3">
          <p className="text-sm">Somar as próximas faturas</p>
          <Skeleton className="h-[18px] w-8 rounded-full bg-foreground/10" />
        </div>
        <div className="mt-2 divide-y">
          {LIST.slice(0, 3).map((key) => (
            <div key={key} className="flex h-20 items-center gap-3">
              <BankMark />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="mt-2 h-3 w-28 max-w-full" />
              </div>
              <Skeleton className="h-3.5 w-20 shrink-0" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function CoverageSkeleton() {
  return (
    <Page className="max-w-5xl py-6 md:py-9">
      <NavigationBackButton />
      <div className="mt-5 mb-6">
        <p className="text-xs tracking-[.14em] text-muted-foreground uppercase">
          Cofrinho × faturas
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">
          Dá para pagar as faturas?
        </h1>
      </div>
      <div className="mb-6 flex gap-2 overflow-x-clip py-1">
        <Pills height="h-9" widths={['w-[69px]', 'w-[106px]', 'w-[103px]']} />
      </div>
      <CoverageDataSkeleton />
    </Page>
  );
}

/** Entrou / Saiu e "Para onde foi", na página de um banco. */
export function BankSummarySkeleton() {
  return (
    <>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {['Entrou', 'Saiu'].map((label) => (
          <div key={label} className="rounded-2xl border bg-card p-3.5">
            <p className="text-[11px] text-muted-foreground">{label}</p>
            <Text line="mt-1 h-5" bar="h-3.5" width="w-24" />
          </div>
        ))}
      </div>
      <section className="mt-4 rounded-3xl border bg-card p-5">
        <h2 className="text-sm font-semibold">Para onde foi</h2>
        <div className="mt-3 space-y-3">
          {['w-36', 'w-24', 'w-28'].map((width, index) => (
            <div key={width}>
              <div className="flex h-5 items-center justify-between">
                <Skeleton className={cn('h-3.5', width)} />
                <Skeleton className="h-3.5 w-16" />
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-muted">
                <Skeleton
                  className={cn(
                    'h-full rounded-full bg-foreground/15',
                    ['w-4/5', 'w-2/5', 'w-1/5'][index],
                  )}
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

/** O extrato da conta: um grupo por dia. */
export function BankStatementSkeleton() {
  return LIST.slice(0, 4).map((key) => (
    <div key={key} className={key ? 'mt-5' : 'mt-4'}>
      <Text line="h-4 px-1" width="w-36" />
      <div className="mt-2 flex h-[62px] items-center gap-3 rounded-3xl border bg-card px-4">
        <Skeleton className="size-9 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1">
          <Skeleton className="h-3.5 w-36 max-w-full" />
          <Skeleton className="mt-1.5 h-3 w-28 max-w-full" />
        </div>
        <Skeleton className="h-3.5 w-16 shrink-0" />
      </div>
    </div>
  ));
}

export function BankSkeleton() {
  return (
    <Page className="mx-auto max-w-2xl py-6 md:py-9">
      <NavigationBackButton />
      <section className="mt-5 rounded-[2rem] border bg-card p-6">
        <div className="flex items-center gap-3">
          <BankMark />
          <div>
            <Text line="h-7" bar="h-5" width="w-24" />
            <Text line="h-4" width="w-36" />
          </div>
        </div>
        <div className="mt-6 flex h-7 items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">Saldo disponível</p>
          <Skeleton className="h-7 w-[102px] rounded-full" />
        </div>
        <Text line="mt-1 h-10" bar="h-9" width="w-48" />
        <Skeleton className="mt-5 h-20 rounded-xl" />
      </section>
      <div className="mt-6 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Resumo</h2>
        <div className="flex gap-1.5">
          <Pills height="h-7" widths={['w-[66px]', 'w-[66px]', 'w-[66px]']} />
        </div>
      </div>
      <BankSummarySkeleton />
      <div className="mt-8 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Extrato</h2>
        <div className="flex min-w-0 gap-1.5 overflow-x-clip">
          <Pills
            height="h-7"
            widths={['w-12', 'w-[74px]', 'w-[60px]', 'w-[70px]']}
          />
        </div>
      </div>
      <BankStatementSkeleton />
    </Page>
  );
}

/** Parcelamentos: o que falta, mês a mês e a lista do próximo mês. */
export function InstallmentsSkeleton() {
  const bars = ['h-24', 'h-24', 'h-16', 'h-16', 'h-16', 'h-16', 'h-16', 'h-10'];
  return (
    <Page className="max-w-3xl py-6 md:py-9">
      <NavigationBackButton />
      <div className="mt-5">
        <p className="text-[11px] tracking-[.14em] text-muted-foreground uppercase">
          Parcelamentos
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">
          O que falta pagar
        </h1>
      </div>
      <section className="mt-6 rounded-3xl border bg-card p-5 md:p-6">
        <p className="text-xs text-muted-foreground">Falta pagar</p>
        <Text line="mt-1 h-10" bar="h-9" width="w-48" />
        <div className="mt-5 grid grid-cols-3 gap-3 border-t pt-4">
          {['w-16', 'w-6', 'w-14'].map((width, index) => (
            <div key={width}>
              <Text
                line="h-[17px]"
                bar="h-2.5"
                width={['w-20', 'w-14', 'w-16'][index]}
              />
              <Text line="mt-0.5 h-5" bar="h-3.5" width={width} />
            </div>
          ))}
        </div>
      </section>
      <section className="mt-6 overflow-clip rounded-3xl border bg-card pt-5 pb-3">
        <h2 className="px-5 text-sm font-semibold md:px-6">Mês a mês</h2>
        <div className="mt-3 flex h-[173px] items-end gap-2 px-4 pb-2 md:px-5">
          {bars.map((height, index) => (
            <div
              key={index}
              className="grid min-w-16 flex-1 justify-items-center gap-2"
            >
              <Skeleton className="h-2.5 w-9" />
              <Skeleton className={cn('w-10 rounded-lg', height)} />
              <Skeleton className="h-2.5 w-8" />
            </div>
          ))}
        </div>
      </section>
      <section className="mt-6">
        <div className="flex items-center justify-between px-1">
          <Text line="h-5" bar="h-3.5" width="w-28" />
          <Text line="h-5" bar="h-3.5" width="w-16" />
        </div>
        <div className="mt-2 divide-y divide-border/50 rounded-3xl border bg-card px-3 md:px-4">
          {LIST.slice(0, 2).map((key) => (
            <div key={key} className="flex h-[73px] items-center gap-3.5">
              <BankMark />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-3.5 w-32 max-w-full" />
                <Skeleton className="mt-2 h-3 w-24 max-w-full" />
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="h-6 w-[88px] rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="mt-6">
        <h2 className="px-1 text-sm font-semibold">Compras parceladas</h2>
        <div className="mt-2 divide-y divide-border/50 rounded-3xl border bg-card px-3 md:px-4">
          {LIST.slice(0, 2).map((key) => (
            <div key={key} className="h-[82px] pt-3">
              <div className="flex items-center gap-3.5">
                <BankMark />
                <div className="min-w-0 flex-1">
                  <Skeleton className="h-3.5 w-28 max-w-full" />
                  <Skeleton className="mt-2 h-3 w-40 max-w-full" />
                </div>
                <div className="flex flex-col items-end">
                  <Skeleton className="h-3.5 w-20" />
                  <Skeleton className="mt-2 h-3 w-14" />
                </div>
              </div>
              <Skeleton className="mt-3 ml-[4.25rem] h-1.5 rounded-full" />
            </div>
          ))}
        </div>
      </section>
    </Page>
  );
}

/** Raio-x dos gastos: título com o mês, os indicadores e os destaques. */
export function ChartsSkeleton() {
  return (
    <Page className="space-y-6 py-7 md:py-10">
      <NavigationBackButton />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs tracking-[.18em] text-muted-foreground uppercase">
            Raio-x dos gastos
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">
            Para onde seu dinheiro está indo
          </h1>
        </div>
        <Skeleton className="h-11 w-[199px] rounded-full" />
      </div>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {['w-32', 'w-44', 'w-24', 'w-36'].map((width, index) => (
          <div key={width} className="rounded-2xl border bg-card p-5">
            <Text line="h-4" width={width} />
            <Text line="mt-2 h-8" bar="h-6" width="w-36" />
            {index === 0 && <Text line="mt-1 h-6" width="w-20" />}
            <Text line="mt-1.5 h-5" width="w-56" />
          </div>
        ))}
      </section>
      <section className="rounded-3xl border bg-card p-5 md:p-6">
        <h2 className="font-semibold">Destaques</h2>
        <div className="mt-3 space-y-2.5">
          {['w-3/5', 'w-2/5', 'w-1/2'].map((width) => (
            <div key={width} className="flex gap-2.5">
              <Skeleton className="mt-2 size-1.5 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1">
                <Text line="h-[23px]" bar="h-3.5" width="w-full" />
                <Text line="h-[23px] md:hidden" bar="h-3.5" width={width} />
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-3xl border bg-card p-5 md:p-6">
        <h2 className="font-semibold">Ritmo do mês</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Quanto já saiu, dia a dia, e onde o mês termina se continuar assim
        </p>
        <Skeleton className="mt-5 h-72 rounded-2xl" />
      </section>
    </Page>
  );
}

/** Benefícios: o saldo e quanto dá hoje, o próximo depósito, a carteira e o
 * extrato do ciclo. */
export function BenefitsSkeleton() {
  return (
    <Page className="mx-auto max-w-2xl py-6 md:py-9">
      <NavigationBackButton className="mb-5" />
      <div className="flex h-8 items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Skeleton className="size-6 rounded-md" />
          <Skeleton className="h-3.5 w-14" />
        </div>
        <Skeleton className="h-7 w-24 rounded-full bg-foreground/15" />
      </div>
      <BenefitsDataSkeleton />
    </Page>
  );
}

/** O que vem depois do nome da empresa; usado também dentro da tela
 * (benefits-page.tsx). */
export function BenefitsDataSkeleton() {
  const number = (label: string, note: string) => (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <Text line="mt-1 h-7" bar="h-5" width="w-24" />
      <Text line="mt-0.5 h-4" width={note} />
    </div>
  );
  return (
    <div aria-busy="true" aria-label="Carregando os benefícios">
      <Text line="mt-1 h-10" bar="h-9" width="w-44" />
      <Text line="mt-1.5 h-5" width="w-56" />
      <Skeleton className="mt-3 h-1.5 rounded-full" />
      <Text line="mt-1.5 h-4" width="w-28" />
      <div className="mt-5 flex gap-2 py-0.5">
        <Pills height="h-7" widths={['w-14', 'w-12']} />
      </div>
      <GroupedSection className="mt-5 first:mt-5">
        <GroupedRow
          title="Próximo depósito"
          subtitle={<Text line="h-[18px]" width="w-44" />}
          trailing={<Skeleton className="h-7 w-16 rounded-full" />}
        />
      </GroupedSection>
      <section className="mt-4 rounded-3xl border bg-card p-5">
        <div className="flex h-5 items-center gap-2.5">
          <Skeleton className="size-5 shrink-0 rounded-md" />
          <Skeleton className="h-3.5 w-20" />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4">
          {number('Saldo', 'w-24')}
          {number('Hoje dá', 'w-32')}
        </div>
        <div className="mt-4 border-t border-border/70 pt-4">
          <Text line="h-5" bar="h-3.5" width="w-48" />
          <Text line="mt-0.5 h-4" width="w-60" />
          <Skeleton className="mt-3 h-1.5 rounded-full" />
        </div>
        <div className="mt-4 flex items-center justify-between gap-4 border-t border-border/70 pt-4">
          <div>
            <p className="text-sm">Contar como dinheiro</p>
            <p className="text-xs text-muted-foreground">
              Entra no “Ainda dá para gastar” do mês e do dia
            </p>
          </div>
          <Skeleton className="h-[18px] w-8 shrink-0 rounded-full" />
        </div>
        <div className="mt-4 flex gap-2">
          <Skeleton className="h-7 w-28 rounded-full bg-foreground/15" />
          <Skeleton className="h-7 w-36 rounded-full" />
        </div>
      </section>
      <p className="mt-3 px-4 text-[13px] leading-snug text-muted-foreground">
        Ao lançar uma compra, escolha o benefício como forma de pagamento. Para
        editar ou remover, vá em Configurações, Bancos e cartões.
      </p>
      <div className="mt-8 mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Extrato do ciclo</h2>
        <Skeleton className="h-8 w-[244px] rounded-full" />
      </div>
      <div className="rounded-3xl border bg-card px-3 pt-1 pb-3">
        {LIST.slice(0, 4).map((key) => (
          <div key={key}>
            <Text line="mx-2 mt-4 mb-1 h-4" bar="h-2.5" width="w-20" />
            <div className="flex h-14 items-center gap-3.5 px-2">
              <BankMark />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-3.5 w-36 max-w-full" />
                <Skeleton className="mt-1.5 h-3 w-24 max-w-full" />
              </div>
              <Skeleton className="h-3.5 w-16 shrink-0" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SettingsRow({ width }: { width: string }) {
  return (
    <GroupedRow
      icon={<Skeleton className="size-6 shrink-0" />}
      title={<Text line="h-[21px]" bar="h-3.5" width={width} />}
      subtitle={<Text line="h-[18px]" width="w-52" />}
      trailing={<Skeleton className="size-4 shrink-0" />}
    />
  );
}

/** Uma seção de Configurações que ainda busca os dados. */
export function SettingsRowsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando">
      <GroupedSection>
        {['w-32', 'w-24', 'w-40', 'w-28'].map((width) => (
          <SettingsRow key={width} width={width} />
        ))}
      </GroupedSection>
    </div>
  );
}

/** Configurações: o índice não depende de dado, então já vem escrito. */
export function SettingsSkeleton() {
  const sections: [string, ...[string, string][]][] = [
    [
      'Seu dinheiro',
      ['Bancos e cartões', 'Contas, saldos, limites e datas da fatura'],
      ['Onde cada cofrinho aparece', 'Telas e totais de cada cofrinho'],
    ],
    [
      'Categorias',
      ['Categorias', 'Crie as suas ou veja todas'],
      ['Nomes e categorias automáticas', 'Regras para o que você lança'],
    ],
    [
      'Avisos e segurança',
      ['Notificações', 'Vencimentos, assinaturas e parcelas'],
      ['Bloqueio do app', 'Face ID para abrir o Vetra'],
    ],
    [
      'Conta e privacidade',
      ['Sua conta', 'Nome, senha, dados e sair'],
      ['Privacidade', 'O que é guardado e quem vê'],
      ['Termos de uso', 'As regras do app'],
    ],
  ];
  return (
    <Page className="mx-auto max-w-2xl pt-4 md:pt-8">
      <NavigationBackButton />
      <BigTitle>Configurações</BigTitle>
      <p className="mt-2 mb-7 text-[15px] text-muted-foreground">
        Bancos, categorias, segurança e a sua conta.
      </p>
      {sections.map(([title, ...rows]) => (
        <GroupedSection key={title} title={title}>
          {rows.map(([name, hint]) => (
            <GroupedRow
              key={name}
              icon={<Skeleton className="size-6 shrink-0" />}
              title={name}
              subtitle={hint}
              trailing={<Skeleton className="size-4 shrink-0" />}
            />
          ))}
        </GroupedSection>
      ))}
    </Page>
  );
}

/** Linhas de aviso, usadas também dentro da tela. */
export function NotificationRowsSkeleton() {
  return (
    <GroupedSection>
      {['w-44', 'w-36', 'w-52', 'w-40', 'w-44'].map((width, index) => (
        <GroupedRow
          key={index}
          icon={<Skeleton className="size-6 shrink-0" />}
          title={<Text line="h-[21px]" bar="h-3.5" width={width} />}
          subtitle={<Text line="h-[18px]" width="w-56" />}
          trailing={<Skeleton className="h-3 w-9 shrink-0" />}
        />
      ))}
    </GroupedSection>
  );
}

export function NotificationsSkeleton() {
  return (
    <Page className="mx-auto max-w-2xl pt-4 pb-28 md:py-9">
      <NavigationBackButton />
      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="[&>h1]:mt-0">
          <BigTitle>Notificações</BigTitle>
          <Text line="mt-2 h-[23px]" bar="h-3.5" width="w-24" />
        </div>
        <Skeleton className="size-11 rounded-full" />
      </div>
      <div className="mt-5 flex gap-2">
        <Pills height="h-7" widths={['w-[57px]', 'w-[77px]', 'w-[89px]']} />
      </div>
      <div className="mt-6">
        <NotificationRowsSkeleton />
      </div>
    </Page>
  );
}

/** Retrospectiva: o mês, o cartão do total e o ritmo do mês. */
export function RecapSkeleton() {
  const stat = (key: number) => (
    <div key={key}>
      <Text line="h-5" width="w-16" />
      <Text line="mt-0.5 h-[26px]" bar="h-4" width="w-20" />
    </div>
  );
  return (
    <Page className="mx-auto max-w-2xl pt-4 pb-28 md:py-9">
      <NavigationBackButton />
      <BigTitle>Retrospectiva</BigTitle>
      <div className="mt-5 flex items-center justify-between gap-2">
        <Skeleton className="size-11 rounded-full" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="size-11 rounded-full" />
      </div>
      <div className="mt-6">
        <div className="rounded-[22px] bg-card p-5 ring-1 ring-border/60">
          <p className="text-[13px] text-muted-foreground">Você gastou</p>
          <Text line="mt-1 h-[50px]" bar="h-9" width="w-52" />
          <Text line="mt-2 h-5" width="w-48" />
          <Text line="mt-1 h-5" width="w-64" />
          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-border/70 pt-4">
            {[0, 1, 2].map(stat)}
          </div>
        </div>
        <GroupedSection title="Ritmo do mês">
          <div className="p-5">
            <Text line="h-5" bar="h-3.5" width="w-full" />
            <Text line="h-[21px]" bar="h-3.5" width="w-2/5" />
            <Skeleton className="mt-4 h-32 rounded-2xl" />
            <div className="mt-2 flex h-[17px] items-center justify-between">
              <Skeleton className="h-2.5 w-7" />
              <Skeleton className="h-2.5 w-8" />
            </div>
            <div className="mt-3 flex h-[18px] items-center gap-4">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-16" />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-4 border-t border-border/70 pt-4 sm:grid-cols-3">
              {[0, 1, 2].map((key) => (
                <div key={key}>
                  {stat(key)}
                  {key !== 1 && <Text line="h-[17.5px]" width="w-24" />}
                </div>
              ))}
            </div>
          </div>
        </GroupedSection>
        <GroupedSection title="Para onde foi">
          {['w-28', 'w-20', 'w-24', 'w-32'].map((width) => (
            <div key={width} className="h-[83px] px-4 pt-3.5">
              <div className="flex h-5 items-center justify-between">
                <Skeleton className={cn('h-3.5', width)} />
                <Skeleton className="h-3.5 w-20" />
              </div>
              <Skeleton className="mt-2 h-1.5 rounded-full" />
              <Text line="mt-2 h-4" width="w-24" />
            </div>
          ))}
        </GroupedSection>
      </div>
    </Page>
  );
}

/** Revisar compras: o cartão com nome, categoria e os dois botões. */
export function ReviewSkeleton() {
  const chips =
    'w-24 w-20 w-28 w-16 w-24 w-20 w-24 w-28 w-20 w-16 w-24 w-20'.split(' ');
  return (
    <Page className="max-w-xl py-6 md:py-9">
      <NavigationBackButton />
      <h1 className="mt-5 text-2xl font-semibold tracking-tight">
        Revisar compras
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Compras sem categoria ou com nome estranho. Cada uma que você resolve
        vira regra: as próximas já chegam certas.
      </p>
      <section className="mt-6 rounded-3xl border bg-card p-5 shadow-sm md:p-6">
        <Text line="h-4" width="w-12" />
        <div className="mt-3 flex items-center gap-3.5">
          <BankMark />
          <div className="min-w-0 flex-1">
            <Text line="h-6" bar="h-4" width="w-40" />
            <Text line="mt-0.5 h-4" width="w-52" />
          </div>
        </div>
        <Skeleton className="mt-3 h-6 w-28 rounded-full" />
        <p className="mt-5 text-sm">Chamar de</p>
        <Skeleton className="mt-2 h-11 rounded-full" />
        <p className="mt-5 text-sm">Categoria</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {chips.map((width, index) => (
            <Skeleton key={index} className={cn('h-7 rounded-full', width)} />
          ))}
        </div>
        <div className="mt-6 flex gap-2">
          <Skeleton className="h-11 flex-1 rounded-full" />
          <Skeleton className="h-11 w-20 rounded-full" />
        </div>
      </section>
    </Page>
  );
}

/** Simulador: valor e parcelas em cima, como vai pagar embaixo. */
export function SimulatorSkeleton() {
  return (
    <Page className="mx-auto max-w-2xl pt-4 pb-28 md:py-9">
      <NavigationBackButton />
      <BigTitle>Simulador</BigTitle>
      <p className="mt-2 text-[15px] leading-snug text-muted-foreground">
        Veja como uma compra pesa no mês e em quais faturas cada parcela cairia.
        Nada é salvo.
      </p>
      <section className="mt-6 rounded-[22px] bg-card px-4 py-5 ring-1 ring-border/60">
        <p className="text-center text-[13px] text-muted-foreground">
          Valor da compra
        </p>
        <Skeleton className="mt-1 h-16 rounded-full" />
        <div className="mt-4 border-t border-border/60 pt-4">
          <p className="text-center text-[13px] text-muted-foreground">
            Parcelas
          </p>
          <div className="mt-2 flex h-[53px] items-center justify-center gap-5">
            <Skeleton className="size-11 rounded-full" />
            <div className="grid min-w-32 justify-items-center gap-2">
              <Skeleton className="h-6 w-9" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="size-11 rounded-full" />
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Pills height="h-11" widths={LIST.map(() => 'w-12')} />
          </div>
        </div>
      </section>
      <GroupedSection title="Como vai pagar">
        {['Cartão', 'Data da compra', 'Orçamento do mês'].map(
          (label, index) => (
            <GroupedRow
              key={label}
              className={index ? undefined : 'h-[68px]'}
              icon={
                index ? <Skeleton className="size-6 shrink-0" /> : <BankMark />
              }
              title={label}
              subtitle={index === 2 ? 'Opcional' : undefined}
              trailing={
                <Skeleton
                  className={cn(
                    'h-11 shrink-0 rounded-full',
                    ['w-[168px]', 'w-40', 'w-36'][index],
                  )}
                />
              }
            />
          ),
        )}
      </GroupedSection>
    </Page>
  );
}

/** Privacidade e Termos: texto corrido, sem a barra do topo. */
function LegalSkeleton({ title }: { title: string }) {
  return (
    <Page className="pt-[calc(env(safe-area-inset-top)+1.5rem)]">
      <div className="mx-auto max-w-2xl">
        <NavigationBackButton className="mb-6" />
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <Text line="mt-2 h-5" width="w-52" />
        {[12, 4, 11, 4].map((lines, section) => (
          <div key={section} className="mt-8">
            <Text line="h-7" bar="h-4" width="w-40" />
            <div className="mt-2">
              {Array.from({ length: lines }, (_, key) => (
                <Text
                  key={key}
                  line="h-6"
                  width={key === lines - 1 ? 'w-1/2' : 'w-full'}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </Page>
  );
}

export const PrivacySkeleton = () => (
  <LegalSkeleton title="Política de privacidade" />
);
export const TermsSkeleton = () => <LegalSkeleton title="Termos de uso" />;
