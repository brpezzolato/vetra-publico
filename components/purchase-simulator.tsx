'use client';

import { dateFormat } from '@/lib/intl-cache';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Decimal from 'decimal.js';
import {
  CalendarDays,
  Check,
  CreditCard,
  Minus,
  PiggyBank as PiggyBankIcon,
  Plus,
  ReceiptText,
  Repeat2,
  ShoppingBag,
  Target,
  TicketPercent,
} from 'lucide-react';
import { AppHeader } from '@/components/app-header';
import { NavigationBackButton } from '@/components/navigation-back-button';
import { DateInput } from '@/components/date-input';
import { CardName, useCardName } from '@/components/card-name';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { GroupedRow, GroupedSection, RowIcon } from '@/components/grouped-list';
import {
  saoDate,
  type CardCycle,
  type RecurringExpense,
} from '@/lib/expense-insights';
import type { FinancialEntry } from '@/lib/financial-tracker';
import { sortPaymentCardsByUsage, type PaymentCard } from '@/lib/payment-cards';
import { simulatePurchaseInvoices } from '@/lib/purchase-simulator';
import {
  compareInstallmentsWithCash,
  type PaymentOption,
} from '@/lib/installment-vs-cash';
import { useVaultData } from '@/lib/use-vault-data';
import { useSettled } from '@/lib/screen-transition';
import type { PiggyBank } from '@/lib/domain';
import { Private } from '@/components/private-value';
import { money } from '@/lib/money';
import { cn } from '@/lib/utils';

/* Simulador de compra no jeito do iPhone: o valor em destaque no topo
   (como no Apple Pay), parcelas por toque, e o resultado em listas
   agrupadas. Nada é salvo, exceto o orçamento, neste aparelho. */

const monthLabel = (value: string) =>
  dateFormat('pt-BR', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(new Date(`${value}T12:00:00Z`))
    .replace('.', '');

const longMonthLabel = (yearMonth: string) =>
  dateFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${yearMonth}-15T12:00:00Z`));

const MIN_INSTALLMENTS = 1;
const MAX_INSTALLMENTS = 36;
const QUICK_INSTALLMENTS = [1, 2, 3, 6, 10, 12, 18, 24];

const clampInstallments = (value: number) =>
  Math.max(MIN_INSTALLMENTS, Math.min(MAX_INSTALLMENTS, value || 1));

export function PurchaseSimulator({
  entries,
  cards,
  cycles,
  subscriptions,
  initialError,
}: {
  entries: FinancialEntry[];
  cards: PaymentCard[];
  cycles: CardCycle[];
  subscriptions: RecurringExpense[];
  initialError: string;
}) {
  const cardName = useCardName();
  const router = useRouter();
  const settled = useSettled();
  const orderedCards = useMemo(
    () =>
      sortPaymentCardsByUsage(
        cards,
        entries.map((item) => item.account),
      ).filter((card) =>
        cycles.some((cycle) => cycle.account === card.account),
      ),
    [cards, cycles, entries],
  );
  const [amount, setAmount] = useState('');
  const [budget, setBudget] = useState('');
  const [installments, setInstallments] = useState(1);
  const [account, setAccount] = useState(orderedCards[0]?.account ?? '');
  const [purchaseDate, setPurchaseDate] = useState(saoDate(new Date()));
  useEffect(() => {
    const saved = window.localStorage.getItem('vetra:monthly-budget') ?? '';
    queueMicrotask(() => setBudget(saved ? money(saved) : ''));
  }, []);
  const numericAmount = new Decimal(amount.replace(/\D/g, '') || 0).div(100);
  const numericBudget = new Decimal(budget.replace(/\D/g, '') || 0).div(100);
  const cycle = cycles.find((item) => item.account === account);
  const selectedCard = orderedCards.find((card) => card.account === account);
  const projections =
    cycle && numericAmount.gt(0)
      ? simulatePurchaseInvoices({
          total: numericAmount,
          installments: clampInstallments(installments),
          purchaseDate,
          cycle,
        })
      : [];
  const month = purchaseDate.slice(0, 7);
  const spentThisMonth = entries
    .filter(
      (item) =>
        item.entry_type === 'expense' &&
        saoDate(item.occurred_at).startsWith(month),
    )
    .reduce((sum, item) => sum.plus(item.amount), new Decimal(0));
  const monthlySubscriptions = subscriptions.reduce(
    (sum, item) =>
      sum.plus(
        item.frequency === 'yearly'
          ? new Decimal(item.amount).div(12)
          : item.amount,
      ),
    new Decimal(0),
  );
  const firstInstallment = projections[0]
    ? new Decimal(projections[0].amount)
    : new Decimal(0);
  const estimatedMonth = spentThisMonth
    .plus(monthlySubscriptions)
    .plus(firstInstallment);
  const budgetRemaining = numericBudget.gt(0)
    ? numericBudget.minus(estimatedMonth)
    : null;
  const overBudget = budgetRemaining?.isNegative() ?? false;

  const maskMoney = (value: string, setter: (value: string) => void) => {
    const digits = value.replace(/\D/g, '').slice(0, 16);
    const next = digits ? money(new Decimal(digits).div(100)) : '';
    setter(next);
    return digits ? new Decimal(digits).div(100).toFixed(2) : '';
  };

  const stepInstallments = (delta: number) =>
    setInstallments((current) => clampInstallments(current + delta));

  /* Barra do mês: gasto, assinaturas e a parcela desta compra, numa escala
     que vai até o orçamento (ou até a estimativa, se passar dele). */
  const scale = Decimal.max(estimatedMonth, numericBudget);
  const share = (part: Decimal) =>
    scale.gt(0) ? part.div(scale).times(100).toNumber() : 0;
  const segments = [
    { key: 'spent', value: spentThisMonth, color: 'bg-sky-500' },
    { key: 'subs', value: monthlySubscriptions, color: 'bg-violet-500' },
    { key: 'purchase', value: firstInstallment, color: 'bg-orange-500' },
  ].filter((item) => item.value.gt(0));

  return (
    <main className="min-h-dvh bg-background pb-[max(2rem,env(safe-area-inset-bottom))]">
      <AppHeader onRefresh={() => router.refresh()} />
      <div className="app-container mx-auto max-w-2xl pt-4 pb-28 md:py-9">
        <NavigationBackButton fallback="/" className="mb-4" />
        <h1 className="text-[34px] leading-none font-bold tracking-[-0.02em]">
          Simulador
        </h1>
        <p className="mt-2 text-[15px] leading-snug text-muted-foreground">
          Veja como uma compra pesa no mês e em quais faturas cada parcela
          cairia. Nada é salvo.
        </p>

        {initialError && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            Não foi possível carregar todos os dados do simulador.
          </p>
        )}

        {/* Destaque: o valor e as parcelas, o que mais se mexe na tela. */}
        <section className="mt-6 rounded-[22px] bg-card px-4 pt-5 pb-5 ring-1 ring-border/60">
          <label
            htmlFor="simulation-amount"
            className="block text-center text-[13px] font-medium text-muted-foreground"
          >
            Valor da compra
          </label>
          <Input
            id="simulation-amount"
            inputMode="numeric"
            autoComplete="off"
            value={amount}
            onChange={(event) => maskMoney(event.target.value, setAmount)}
            placeholder="R$ 0,00"
            className="mt-1 h-16 border-transparent bg-transparent text-center text-[40px] font-bold tracking-[-0.02em] tabular-nums shadow-none placeholder:text-muted-foreground/50 md:text-[40px] dark:bg-transparent"
          />

          <fieldset className="m-0 mt-4 min-w-0 border-0 border-t border-border/60 p-0 pt-4">
            <legend className="sr-only">Parcelas</legend>
            <p
              aria-hidden="true"
              className="text-center text-[13px] font-medium text-muted-foreground"
            >
              Parcelas
            </p>
            <div className="mt-2 flex items-center justify-center gap-5">
              <Button
                variant="glass-quiet"
                size="icon"
                className="size-11 rounded-full"
                aria-label="Uma parcela a menos"
                disabled={installments <= MIN_INSTALLMENTS}
                onClick={() => stepInstallments(-1)}
              >
                <Minus className="size-5" />
              </Button>
              <div className="min-w-32 text-center" aria-live="polite">
                <p className="text-2xl font-semibold tabular-nums">
                  {installments}x
                </p>
                <p className="mt-0.5 text-[13px] text-muted-foreground tabular-nums">
                  {projections[0] ? (
                    <>
                      {installments === 1 ? 'parcela única de ' : 'de '}
                      <Private>{money(projections[0].amount)}</Private>
                    </>
                  ) : installments === 1 ? (
                    'parcela única'
                  ) : (
                    `${installments} parcelas`
                  )}
                </p>
              </div>
              <Button
                variant="glass-quiet"
                size="icon"
                className="size-11 rounded-full"
                aria-label="Uma parcela a mais"
                disabled={installments >= MAX_INSTALLMENTS}
                onClick={() => stepInstallments(1)}
              >
                <Plus className="size-5" />
              </Button>
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {QUICK_INSTALLMENTS.map((value) => (
                <Button
                  key={value}
                  size="sm"
                  variant={installments === value ? 'glass' : 'glass-quiet'}
                  aria-pressed={installments === value}
                  className="h-11 min-w-12 px-3 text-sm tabular-nums"
                  onClick={() => setInstallments(value)}
                >
                  {value}x
                </Button>
              ))}
            </div>
          </fieldset>
        </section>

        <GroupedSection
          title="Como vai pagar"
          footer="O orçamento fica salvo somente neste aparelho para novas simulações."
        >
          <GroupedRow
            icon={
              selectedCard ? (
                <PaymentCardIcon bankId={selectedCard.bank_id} />
              ) : (
                <RowIcon icon={CreditCard} />
              )
            }
            title={<label htmlFor="simulation-card">Cartão</label>}
            trailing={
              <Select
                value={account}
                onValueChange={(value) => value && setAccount(value)}
              >
                <SelectTrigger
                  id="simulation-card"
                  className="max-w-[58vw] min-w-0 overflow-hidden sm:max-w-72"
                >
                  <SelectValue>
                    {(value: string) =>
                      value ? cardName(value) : 'Escolha um cartão'
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="end"
                  className="w-auto min-w-(--anchor-width)"
                >
                  {orderedCards.map((card) => (
                    <SelectItem key={card.account} value={card.account}>
                      <PaymentCardIcon bankId={card.bank_id} />
                      <span className="truncate">
                        <CardName account={card.account} />
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
          <GroupedRow
            icon={<RowIcon icon={CalendarDays} />}
            title={<label htmlFor="simulation-date">Data da compra</label>}
            trailing={
              <DateInput
                id="simulation-date"
                value={purchaseDate}
                onValueChange={setPurchaseDate}
                className="w-40 shrink-0"
              />
            }
          />
          <GroupedRow
            icon={<RowIcon icon={Target} />}
            title={<label htmlFor="simulation-budget">Orçamento do mês</label>}
            subtitle="Opcional"
            trailing={
              <Input
                id="simulation-budget"
                inputMode="numeric"
                autoComplete="off"
                value={budget}
                onChange={(event) => {
                  const raw = maskMoney(event.target.value, setBudget);
                  window.localStorage.setItem('vetra:monthly-budget', raw);
                }}
                placeholder="R$ 0,00"
                className="w-36 shrink-0 text-right tabular-nums"
              />
            }
          />
        </GroupedSection>

        <GroupedSection title={`Como fica ${longMonthLabel(month)}`}>
          <div className="px-4 pt-4 pb-4">
            <p className="text-[13px] text-muted-foreground">
              Estimativa após compra
            </p>
            <p
              data-private-value
              className={cn(
                'mt-1 text-[34px] leading-none font-bold tracking-[-0.02em] tabular-nums',
                overBudget && 'text-red-500',
              )}
            >
              {money(estimatedMonth)}
            </p>
            {budgetRemaining && (
              <p
                className={cn(
                  'mt-2 text-[15px] font-medium',
                  overBudget
                    ? 'text-red-500'
                    : 'text-emerald-600 dark:text-emerald-400',
                )}
              >
                {overBudget
                  ? 'Ultrapassa o orçamento em '
                  : 'Sobra no orçamento: '}
                <Private>{money(budgetRemaining.abs())}</Private>
              </p>
            )}
            {segments.length > 0 && (
              <div
                aria-hidden="true"
                className="mt-4 flex h-2.5 gap-0.5 overflow-clip rounded-full bg-muted"
              >
                {segments.map((item) => (
                  <span
                    key={item.key}
                    className={cn('h-full', item.color)}
                    style={{ width: `${share(item.value)}%` }}
                  />
                ))}
              </div>
            )}
            {budgetRemaining && (
              <p className="mt-1.5 text-right text-xs text-muted-foreground">
                Orçamento <Private>{money(numericBudget)}</Private>
              </p>
            )}
          </div>
          <div className="shadow-[inset_0_1px_0_var(--border)]">
            <GroupedRow
              icon={<RowIcon icon={ReceiptText} />}
              title="Já gasto no mês"
              trailing={<MoneyValue value={spentThisMonth} />}
            />
            <GroupedRow
              icon={<RowIcon icon={Repeat2} />}
              title="Assinaturas previstas"
              trailing={<MoneyValue value={monthlySubscriptions} />}
            />
            <GroupedRow
              icon={<RowIcon icon={ShoppingBag} />}
              title="Esta compra no mês"
              subtitle={
                projections.length > 1 ? 'Só a primeira parcela' : undefined
              }
              trailing={<MoneyValue value={firstInstallment} />}
            />
          </div>
        </GroupedSection>

        <GroupedSection
          title="Em quais faturas cai"
          footer={
            selectedCard
              ? `Pelo fechamento e vencimento do cartão ${cardName(selectedCard.account)}.`
              : 'Fechamento e vencimento do cartão selecionado.'
          }
        >
          {projections.map((item) => (
            <GroupedRow
              key={item.installment}
              icon={
                <span
                  aria-hidden="true"
                  className="grid h-8 min-w-9 shrink-0 place-items-center rounded-[9px] bg-muted px-1 text-[11px] font-semibold tabular-nums"
                >
                  {item.installment}/{projections.length}
                </span>
              }
              title={
                <span className="capitalize">
                  Fatura de {monthLabel(item.due)}
                </span>
              }
              subtitle={`vence em ${item.due.split('-').reverse().join('/')}`}
              trailing={
                <Private className="text-[15px] font-semibold tabular-nums">
                  {money(item.amount)}
                </Private>
              }
            />
          ))}
          {!projections.length && (
            <p className="px-4 py-6 text-center text-[15px] text-muted-foreground">
              Informe o valor e escolha um cartão configurado para visualizar as
              próximas faturas.
            </p>
          )}
        </GroupedSection>

        {settled && cycle && numericAmount.gt(0) && (
          <InstallmentComparison
            installments={projections}
            singleDue={
              simulatePurchaseInvoices({
                total: numericAmount,
                installments: 1,
                purchaseDate,
                cycle,
              })[0]!.due
            }
          />
        )}
      </div>
    </main>
  );
}

function MoneyValue({ value }: { value: Decimal }) {
  return (
    <Private className="text-[15px] text-muted-foreground tabular-nums">
      {money(value)}
    </Private>
  );
}

const OPTION_LABEL: Record<PaymentOption, string> = {
  installments: 'Parcelado no cartão',
  single: '1x no cartão',
  cash: 'À vista no Pix',
};

const dayMonth = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;

/** Quanto já está num cofrinho: o que entrou menos o que saiu. Ocupa o limite
 * promocional antes da compra. */
const principalOf = (bank: PiggyBank) =>
  bank.transactions.reduce(
    (sum, item) =>
      item.kind === 'withdrawal'
        ? sum - Number(item.amount)
        : item.kind === 'deposit'
          ? sum + Number(item.amount)
          : sum,
    0,
  );

/** O detalhe de cada caminho, para ler embaixo do nome. Fora do JSX: é
 * construção de texto, e quem pinta o valor é o <Private> da linha. */
const yieldNote = (amount: string, until: string) =>
  `rende ${money(amount)} até ${dayMonth(until)}`;
const discountNote = (percent: number, amount: string) =>
  `${percent}% de desconto · ${money(amount)} a menos`;

/** Parcelar sem juros ou pagar à vista, com o dinheiro rendendo no cofrinho
 * escolhido enquanto espera. A conta está em lib/installment-vs-cash.ts. */
function InstallmentComparison({
  installments,
  singleDue,
}: {
  installments: { due: string; amount: string }[];
  singleDue: string;
}) {
  const { banks, rates, loading } = useVaultData();
  const [vaultId, setVaultId] = useState('');
  const [discount, setDiscount] = useState('');
  const vault = banks.find((bank) => bank.id === vaultId) ?? banks[0];
  const lastRate = rates.at(-1)?.rate;
  const discountPercent = Math.min(
    100,
    Math.max(0, Number(discount.replace(',', '.')) || 0),
  );

  const result =
    vault && lastRate
      ? compareInstallmentsWithCash({
          installments,
          singleDue,
          today: saoDate(new Date()),
          dailyCdi: lastRate,
          cashDiscountPercent: discountPercent,
          vault: {
            cdiPercentage: Number(vault.cdi_percentage),
            excessRate: Number(vault.excess_rate),
            rateLimit:
              vault.rate_limit === null ? null : Number(vault.rate_limit),
            alreadyInVault: principalOf(vault),
            iofRegressive: !vault.iof_exempt,
            taxExempt: vault.tax_rule === 'Isento',
          },
        })
      : null;
  const count = installments.length;
  const lastDue = installments.at(-1)?.due ?? singleDue;

  const rows: { option: PaymentOption; detail: string }[] = result
    ? [
        {
          option: 'installments',
          detail:
            count > 1
              ? `${count}x · ${yieldNote(result.installmentYield, lastDue)}`
              : 'Escolha mais de 1 parcela para comparar',
        },
        {
          option: 'single',
          detail: yieldNote(result.singleYield, singleDue),
        },
        {
          option: 'cash',
          detail: discountPercent
            ? discountNote(discountPercent, result.cashDiscount)
            : 'sem desconto, e o dinheiro sai hoje',
        },
      ]
    : [];

  return (
    <>
      <GroupedSection
        title="Parcelar ou pagar à vista?"
        footer="Deixando o dinheiro no cofrinho até cada parcela vencer."
      >
        <GroupedRow
          icon={<RowIcon icon={PiggyBankIcon} />}
          title={<label htmlFor="simulation-vault">Cofrinho</label>}
          trailing={
            <Select
              value={vault?.id ?? ''}
              onValueChange={(value) => value && setVaultId(value)}
            >
              <SelectTrigger
                id="simulation-vault"
                className="max-w-[55vw] min-w-0 overflow-hidden sm:max-w-72"
              >
                <SelectValue placeholder={loading ? 'Carregando…' : 'Nenhum'}>
                  {vault
                    ? `${vault.name} · ${Number(vault.cdi_percentage)}% do CDI`
                    : undefined}
                </SelectValue>
              </SelectTrigger>
              <SelectContent
                align="end"
                className="w-auto min-w-(--anchor-width)"
              >
                {banks.map((bank) => (
                  <SelectItem key={bank.id} value={bank.id}>
                    {bank.name} · {Number(bank.cdi_percentage)}% do CDI
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />
        <GroupedRow
          icon={<RowIcon icon={TicketPercent} />}
          title={
            <label htmlFor="simulation-discount">Desconto à vista no Pix</label>
          }
          trailing={
            <div className="flex shrink-0 items-center gap-1.5">
              <Input
                id="simulation-discount"
                inputMode="decimal"
                autoComplete="off"
                value={discount}
                onChange={(event) =>
                  setDiscount(
                    event.target.value.replace(/[^\d,.]/g, '').slice(0, 5),
                  )
                }
                placeholder="0"
                className="w-20 text-right tabular-nums"
              />
              <span className="text-[15px] text-muted-foreground">%</span>
            </div>
          }
        />
      </GroupedSection>

      {!result ? (
        <GroupedSection>
          <p className="px-4 py-6 text-center text-[15px] text-muted-foreground">
            {loading
              ? 'Carregando o cofrinho e o CDI…'
              : 'É preciso ter um cofrinho cadastrado e o CDI disponível para comparar.'}
          </p>
        </GroupedSection>
      ) : (
        <GroupedSection
          title="Custo real de cada opção"
          footer={
            <>
              <span className="block">
                Custo real é o que sai do bolso menos o que o dinheiro rende
                enquanto espera. Estimativa com o CDI de hoje, a taxa do{' '}
                {vault!.name} e o imposto de renda; se o CDI mudar, o rendimento
                muda junto.
              </span>
              {result.iofBites && (
                <span className="mt-2 block">
                  A primeira parcela vence antes de 30 dias: nesse período o{' '}
                  {vault!.name} cobra IOF sobre o rendimento, e quase nada sobra
                  dela.
                </span>
              )}
            </>
          }
        >
          <div>
            {rows.map(({ option, detail }) => {
              const best = option === result.best;
              return (
                <GroupedRow
                  key={option}
                  className={cn(best && 'bg-emerald-500/8')}
                  icon={
                    <span
                      aria-hidden="true"
                      className={cn(
                        'grid size-6 shrink-0 place-items-center rounded-full',
                        best
                          ? 'bg-emerald-500 text-white'
                          : 'ring-1 ring-border',
                      )}
                    >
                      {best && <Check className="size-4" strokeWidth={3} />}
                    </span>
                  }
                  title={
                    <span className="flex flex-wrap items-center gap-x-2 font-medium">
                      {OPTION_LABEL[option]}
                      {best && (
                        <span className="text-[13px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Melhor
                        </span>
                      )}
                    </span>
                  }
                  subtitle={<Private>{detail}</Private>}
                  trailing={
                    <Private
                      className={cn(
                        'shrink-0 text-[15px] font-semibold tabular-nums',
                        best && 'text-emerald-600 dark:text-emerald-400',
                      )}
                    >
                      {money(result.costs[option])}
                    </Private>
                  }
                />
              );
            })}
          </div>
          <p className="px-4 py-3 text-[15px] shadow-[inset_0_1px_0_var(--border)]">
            <strong>{OPTION_LABEL[result.best]}</strong> sai{' '}
            <Private>{money(result.advantage)}</Private> mais barato que a
            segunda melhor opção.
          </p>
        </GroupedSection>
      )}
    </>
  );
}
