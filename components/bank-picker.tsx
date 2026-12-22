'use client';

import { ChevronRight, Search } from 'lucide-react';
import { useState } from 'react';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { OTHER_BANK_NAME, searchBanks, type BankId } from '@/lib/banks';

/** O acervo de bancos (lib/banks.ts) com busca: a pessoa toca e escolhe. */
export function BankPicker({ onPick }: { onPick: (bank: BankId) => void }) {
  const [query, setQuery] = useState('');
  const options: { id: BankId; name: string; hint?: string }[] = [
    ...searchBanks(query),
    // Sempre à mão, mesmo quando a busca não acha nada.
    {
      id: 'other',
      name: OTHER_BANK_NAME,
      hint: 'Outro banco, vale-refeição ou dinheiro vivo',
    },
  ];
  return (
    <div className="grid min-w-0 gap-3">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          aria-label="Procurar banco"
          placeholder="Procurar banco"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-11 pl-10"
        />
      </div>
      <ScrollArea viewportClassName="max-h-[min(26rem,55dvh)]">
        <ul className="divide-y divide-border/60">
          {options.map((bank) => (
            <li key={bank.id}>
              <button
                type="button"
                onClick={() => onPick(bank.id)}
                className="flex w-full items-center gap-3 rounded-xl px-1 py-2.5 text-left transition-colors active:bg-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <PaymentCardIcon bankId={bank.id} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">
                    {bank.name}
                  </span>
                  {bank.hint && (
                    <span className="block text-xs text-muted-foreground">
                      {bank.hint}
                    </span>
                  )}
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground opacity-60"
                />
              </button>
            </li>
          ))}
        </ul>
      </ScrollArea>
    </div>
  );
}
