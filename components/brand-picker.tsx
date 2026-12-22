'use client';

import { ChevronRight, Search } from 'lucide-react';
import { useState } from 'react';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  OTHER_BANK_NAME,
  searchBanks,
  searchBenefitBrands,
  type BankId,
} from '@/lib/banks';

const TEXT = {
  bank: {
    label: 'Procurar banco',
    other: 'Outro banco ou dinheiro vivo',
    search: searchBanks,
  },
  benefit: {
    label: 'Procurar benefício',
    other: 'Outra empresa de benefício',
    search: searchBenefitBrands,
  },
};

/** O acervo (lib/banks.ts) com busca: a pessoa toca no logo e escolhe. */
export function BrandPicker({
  kind = 'bank',
  onPick,
}: {
  kind?: 'bank' | 'benefit';
  onPick: (brand: BankId) => void;
}) {
  const [query, setQuery] = useState('');
  const text = TEXT[kind];
  const options: { id: BankId; name: string; hint?: string }[] = [
    ...text.search(query),
    // Sempre à mão, mesmo quando a busca não acha nada.
    { id: 'other', name: OTHER_BANK_NAME, hint: text.other },
  ];
  return (
    <div className="grid min-w-0 gap-2">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          aria-label={text.label}
          placeholder={text.label}
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-10 pl-9"
        />
      </div>
      {/* As linhas alinham o logo com o campo; o fundo do toque passa um pouco. */}
      <ScrollArea
        className="-mx-2 -mb-2"
        viewportClassName="max-h-[min(24rem,52dvh)]"
      >
        <ul>
          {options.map((brand) => (
            <li key={brand.id}>
              <button
                type="button"
                onClick={() => onPick(brand.id)}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-muted/50 active:bg-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <PaymentCardIcon bankId={brand.id} size="row" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] leading-snug">
                    {brand.name}
                  </span>
                  {brand.hint && (
                    <span className="block text-xs text-muted-foreground">
                      {brand.hint}
                    </span>
                  )}
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground opacity-50"
                />
              </button>
            </li>
          ))}
        </ul>
      </ScrollArea>
    </div>
  );
}
