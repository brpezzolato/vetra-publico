'use client';

import Decimal from 'decimal.js';
import { Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchBalances } from '@/components/account-balances';
import { AppHeader } from '@/components/app-header';
import { AddBenefitDialog, RechargeDialog } from '@/components/benefit-dialogs';
import { BenefitRow, type BenefitBalance } from '@/components/benefit-row';
import { BrandPicker } from '@/components/brand-picker';
import { GroupedSection } from '@/components/grouped-list';
import { NavigationBackButton } from '@/components/navigation-back-button';
import { Private } from '@/components/private-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { BankId } from '@/lib/banks';
import { subscribeManualRefresh } from '@/lib/manual-refresh';
import { money } from '@/lib/money';
import type { PaymentCard } from '@/lib/payment-cards';
import { createClient } from '@/lib/supabase/client';

/* Benefícios (/beneficios): o saldo de cada vale, recarga e cadastro. Sem
   nenhum, o acervo de logos já aparece na tela para escolher. */
export function BenefitsPage() {
  const client = useMemo(() => createClient(), []);
  const [benefits, setBenefits] = useState<BenefitBalance[] | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState<{
    cards: PaymentCard[];
    brand: BankId | null;
  } | null>(null);
  const [recharging, setRecharging] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setBenefits((await fetchBalances()).benefits);
      setError('');
    } catch {
      setError('Não foi possível carregar os seus benefícios. Tente de novo.');
    }
  }, []);
  useEffect(() => {
    queueMicrotask(() => void load());
    return subscribeManualRefresh(load);
  }, [load]);

  async function openAdd(brand: BankId | null) {
    // Os nomes já usados evitam repetir.
    const { data, error: failure } = await client
      .from('payment_cards')
      .select('*');
    if (failure) return setError('Não foi possível abrir. Tente de novo.');
    setAdding({ cards: (data ?? []) as PaymentCard[], brand });
  }

  const total = (benefits ?? []).reduce(
    (sum, item) => sum.plus(item.balance),
    new Decimal(0),
  );

  return (
    <main className="min-h-dvh bg-background pb-[max(2rem,env(safe-area-inset-bottom))] text-foreground">
      <AppHeader onRefresh={load} />
      <div className="app-container mx-auto max-w-2xl py-6 md:py-9">
        <NavigationBackButton fallback="/" className="mb-5" />
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-sm text-muted-foreground">Benefícios</h1>
            {benefits?.length ? (
              <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
                <Private>{money(total.toNumber())}</Private>
              </p>
            ) : (
              benefits && (
                <p className="mt-1 text-2xl font-semibold tracking-tight">
                  Qual você tem?
                </p>
              )
            )}
          </div>
          {!!benefits?.length && (
            <Button variant="glass" onClick={() => void openAdd(null)}>
              <Plus />
              Adicionar
            </Button>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-5 text-sm text-destructive">
            {error}
          </p>
        )}
        {!benefits ? (
          !error && <Skeleton className="mt-6 h-40 rounded-[22px]" />
        ) : benefits.length ? (
          <GroupedSection
            className="mt-6 first:mt-6"
            footer="Este dinheiro fica fora do “Ainda dá para gastar”. Ao lançar uma compra, escolha o benefício como forma de pagamento. Para editar ou remover, vá em Configurações, Bancos e cartões."
          >
            {benefits.map((benefit) => (
              <BenefitRow
                key={benefit.key}
                benefit={benefit}
                action={
                  <Button
                    size="sm"
                    variant="glass-quiet"
                    className="relative z-10"
                    aria-label={`Recarregar ${benefit.key}`}
                    onClick={() => setRecharging(benefit.key)}
                  >
                    Recarga
                  </Button>
                }
              />
            ))}
          </GroupedSection>
        ) : (
          <section className="mt-6 rounded-[22px] bg-card p-4 ring-1 ring-border/60">
            <BrandPicker
              kind="benefit"
              onPick={(brand) => void openAdd(brand)}
            />
          </section>
        )}
      </div>
      {adding && (
        <AddBenefitDialog
          cards={adding.cards}
          initialBrand={adding.brand}
          onClose={() => setAdding(null)}
          onSaved={load}
        />
      )}
      {recharging && (
        <RechargeDialog
          account={recharging}
          onClose={() => setRecharging(null)}
          onSaved={load}
        />
      )}
    </main>
  );
}
