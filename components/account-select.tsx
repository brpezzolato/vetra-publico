'use client';

import { CardName } from '@/components/card-name';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { PaymentMethodId } from '@/lib/payment-cards';

export type AccountOption = { account: string; bankId: PaymentMethodId };

/** Escolher conta ou cartão, com o logo do banco. */
export function AccountSelect({
  id,
  value,
  options,
  placeholder = 'Escolha',
  onChange,
}: {
  id: string;
  value: string;
  options: AccountOption[];
  placeholder?: string;
  onChange: (account: string) => void;
}) {
  const selected = options.find((option) => option.account === value);
  return (
    <Select
      value={selected?.account ?? ''}
      onValueChange={(next) => next && onChange(next)}
    >
      <SelectTrigger id={id} className="h-11 w-full min-w-0 overflow-hidden">
        {selected ? (
          <span className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            <PaymentCardIcon bankId={selected.bankId} size="sm" />
            <span className="truncate">
              <CardName account={selected.account} />
            </span>
          </span>
        ) : (
          <SelectValue placeholder={placeholder} />
        )}
      </SelectTrigger>
      <SelectContent
        side="bottom"
        alignItemWithTrigger={false}
        className="max-h-[min(16rem,var(--available-height))] w-auto min-w-(--anchor-width) overflow-y-auto"
      >
        {options.map((option) => (
          <SelectItem key={option.account} value={option.account}>
            <PaymentCardIcon bankId={option.bankId} size="sm" />
            <span className="truncate">
              <CardName account={option.account} />
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
