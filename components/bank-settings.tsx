'use client';

import { ChevronRight, LoaderCircle, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AddBankDialog,
  AdjustBalanceDialog,
  EditBankDialog,
} from '@/components/bank-dialogs';
import { fetchBalances, type Balances } from '@/components/account-balances';
import { AddBenefitDialog } from '@/components/benefit-dialogs';
import { GroupedRow, GroupedSection } from '@/components/grouped-list';
import { CardName, useCardName } from '@/components/card-name';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { Private } from '@/components/private-value';
import { Button } from '@/components/ui/button';
import { benefitName, isBenefit, isMoneyAccount } from '@/lib/benefits';
import type { CardCycle } from '@/lib/expense-insights';
import { money } from '@/lib/money';
import { isCreditCard, type PaymentCard } from '@/lib/payment-cards';
import { createClient } from '@/lib/supabase/client';

/** Configurações → Bancos e cartões: tudo o que a pessoa cadastrou. */
export function BankSettings({
  onChanged,
}: {
  onChanged?: () => void | Promise<unknown>;
}) {
  const client = useMemo(() => createClient(), []);
  const cardName = useCardName();
  const [cards, setCards] = useState<PaymentCard[] | null>(null);
  const [cycles, setCycles] = useState<CardCycle[]>([]);
  const [balances, setBalances] = useState<Balances | null>(null);
  const [adding, setAdding] = useState<'bank' | 'benefit' | null>(null);
  const [editing, setEditing] = useState<PaymentCard | null>(null);
  const [adjusting, setAdjusting] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [cardRows, cycleRows, totals] = await Promise.all([
      client.from('payment_cards').select('*').order('created_at'),
      client.from('card_cycles').select('*').eq('kind', 'credit'),
      fetchBalances().catch(() => null),
    ]);
    if (cardRows.error || cycleRows.error) {
      setError('Não foi possível carregar os seus bancos. Tente de novo.');
      setCards((current) => current ?? []);
      return;
    }
    setError('');
    setCards((cardRows.data ?? []) as PaymentCard[]);
    setCycles((cycleRows.data ?? []) as CardCycle[]);
    setBalances(totals);
  }, [client]);

  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  const changed = async () => {
    await Promise.all([load(), onChanged?.()]);
  };
  const cycleOf = (account: string) =>
    cycles.find((cycle) => cycle.account === account);
  const balanceOf = (account: string) =>
    [...(balances?.accounts ?? []), ...(balances?.benefits ?? [])].find(
      (item) => item.key === account,
    )?.balance;

  if (cards === null)
    return (
      <output className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        Carregando…
      </output>
    );

  const accounts = cards.filter(isMoneyAccount);
  const benefits = cards.filter(isBenefit);
  const credit = cards.filter(isCreditCard);
  const chevron = (
    <ChevronRight
      aria-hidden="true"
      className="size-4 shrink-0 text-muted-foreground opacity-60"
    />
  );
  const opener = (card: PaymentCard) => (
    <button
      type="button"
      onClick={() => setEditing(card)}
      className="block w-full truncate text-left after:absolute after:inset-0 after:content-['']"
    >
      <CardName account={card.account} />
    </button>
  );

  return (
    <div>
      {error && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {error}
        </p>
      )}
      {!cards.length && !error && (
        <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
          Nenhum banco ainda. Adicione a sua conta com o saldo de agora e, se
          tiver, o cartão com o vencimento e o fechamento.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="glass" onClick={() => setAdding('bank')}>
          <Plus />
          Banco
        </Button>
        <Button variant="glass" onClick={() => setAdding('benefit')}>
          <Plus />
          Benefício
        </Button>
      </div>
      {accounts.length > 0 && (
        <GroupedSection
          title="Contas"
          className="mt-6 first:mt-6"
          footer="O saldo muda sozinho com o que você lança. Se ficar diferente do banco, toque em Ajustar."
        >
          {accounts.map((card) => {
            const balance = balanceOf(card.account);
            return (
              <GroupedRow
                key={card.account}
                icon={<PaymentCardIcon bankId={card.bank_id} />}
                title={opener(card)}
                subtitle={
                  balance === undefined ? undefined : (
                    <span className="tabular-nums">
                      <Private>{money(balance)}</Private>
                    </span>
                  )
                }
                trailing={
                  <>
                    {balance !== undefined && (
                      <Button
                        size="sm"
                        variant="glass-quiet"
                        className="relative z-10"
                        aria-label={`Ajustar o saldo de ${cardName(card.account)}`}
                        onClick={() => setAdjusting(card.account)}
                      >
                        Ajustar
                      </Button>
                    )}
                    {chevron}
                  </>
                }
              />
            );
          })}
        </GroupedSection>
      )}
      {credit.length > 0 && (
        <GroupedSection title="Cartões de crédito" className="mt-6">
          {credit.map((card) => {
            const cycle = cycleOf(card.account);
            return (
              <GroupedRow
                key={card.account}
                icon={<PaymentCardIcon bankId={card.bank_id} />}
                title={opener(card)}
                subtitle={
                  <span className="tabular-nums">
                    {cycle
                      ? `Fecha dia ${cycle.closing_day}, vence dia ${cycle.due_day}`
                      : 'Sem datas da fatura'}
                    {card.credit_limit != null && (
                      <>
                        {' · limite '}
                        <Private>{money(card.credit_limit)}</Private>
                      </>
                    )}
                  </span>
                }
                trailing={chevron}
              />
            );
          })}
        </GroupedSection>
      )}
      {benefits.length > 0 && (
        <GroupedSection title="Benefícios" className="mt-6">
          {benefits.map((card) => {
            const balance = balanceOf(card.account);
            return (
              <GroupedRow
                key={card.account}
                icon={<PaymentCardIcon bankId={card.bank_id} />}
                title={opener(card)}
                subtitle={
                  <span className="tabular-nums">
                    {benefitName(card.benefit)}
                    {balance !== undefined && (
                      <>
                        {' · '}
                        <Private>{money(balance)}</Private>
                      </>
                    )}
                  </span>
                }
                trailing={
                  <>
                    {balance !== undefined && (
                      <Button
                        size="sm"
                        variant="glass-quiet"
                        className="relative z-10"
                        aria-label={`Ajustar o saldo de ${cardName(card.account)}`}
                        onClick={() => setAdjusting(card.account)}
                      >
                        Ajustar
                      </Button>
                    )}
                    {chevron}
                  </>
                }
              />
            );
          })}
        </GroupedSection>
      )}
      {adding === 'benefit' && (
        <AddBenefitDialog
          cards={cards}
          onClose={() => setAdding(null)}
          onSaved={changed}
        />
      )}
      {adding === 'bank' && (
        <AddBankDialog
          cards={cards}
          onClose={() => setAdding(null)}
          onSaved={changed}
        />
      )}
      {editing && (
        <EditBankDialog
          key={editing.account}
          card={editing}
          cards={cards}
          cycle={cycleOf(editing.account)}
          onClose={() => setEditing(null)}
          onSaved={changed}
        />
      )}
      {adjusting && (
        <AdjustBalanceDialog
          account={adjusting}
          balance={balanceOf(adjusting) ?? 0}
          onClose={() => setAdjusting(null)}
          onSaved={changed}
        />
      )}
    </div>
  );
}
