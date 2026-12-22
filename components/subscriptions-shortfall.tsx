'use client';

import Decimal from 'decimal.js';
import { useEffect, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import {
  fetchBalances,
  subscriptionShortfall,
} from '@/components/account-balances';
import { Private } from '@/components/private-value';
import { saoDate } from '@/lib/expense-insights';
import { money } from '@/lib/money';

/* "Faltam R$ X para cobrir as assinaturas do mês": o que está na barra da
   home (contas + limite livre) não fecha as cobranças até o fim do mês. Era
   um aviso da home; fica só aqui. Sem saldo
   lido, não diz nada. */
export function SubscriptionsShortfall() {
  const [short, setShort] = useState<Decimal | null>(null);
  useEffect(() => {
    let alive = true;
    fetchBalances()
      .then((balances) => {
        if (alive)
          setShort(subscriptionShortfall(balances, saoDate(new Date())));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!short?.gt(0)) return null;
  return (
    <p className="mt-3 flex items-start gap-1.5 text-xs font-medium text-destructive">
      <CircleAlert aria-hidden="true" className="mt-px size-3.5 shrink-0" />
      <span>
        Faltam <Private>{money(short.toNumber())}</Private> nas contas e no
        limite livre para cobrir as assinaturas do mês.
      </span>
    </p>
  );
}
