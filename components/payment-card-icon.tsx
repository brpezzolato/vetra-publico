import { BankLogo } from '@/components/bank-logo';
import { Wallet } from 'lucide-react';
import { bankLogoOf } from '@/lib/banks';
import type { PaymentMethodId } from '@/lib/payment-cards';
import { cn } from '@/lib/utils';

const SIZES = {
  xs: { box: 'size-4 rounded-[5px]', px: 16 },
  sm: { box: 'size-6 rounded-md', px: 24 },
  /** Listas compactas: escolher banco, benefícios. */
  row: { box: 'size-7 rounded-lg', px: 28 },
  /** Redondo, para a pílula de saldo da home. */
  pill: { box: 'size-9 rounded-full', px: 36 },
  md: { box: 'size-9 rounded-[10px]', px: 32 },
  lg: { box: 'size-16 rounded-2xl', px: 64 },
} as const;

/**
 * O logo do banco de um cartão ou conta, sem fundo.
 * Usado em faturas, compras, assinaturas e parcelas. Fora do acervo
 * (lib/banks.ts), uma carteira neutra.
 */
export function PaymentCardIcon({
  bankId,
  large = false,
  size = large ? 'lg' : 'md',
}: {
  bankId: PaymentMethodId;
  large?: boolean;
  size?: keyof typeof SIZES;
}) {
  const { box, px } = SIZES[size];
  const logo =
    bankId === 'pix' ? '/logos/pix-symbol-ui.webp' : bankLogoOf(bankId);
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center text-muted-foreground',
        box,
        // Só a carteira neutra tem fundo; o logo fica solto.
        !logo && 'bg-muted',
      )}
    >
      {logo ? (
        <BankLogo
          src={logo}
          size={px}
          className={
            size === 'pill' ? 'size-7' : size === 'md' ? 'size-8' : 'size-full'
          }
        />
      ) : (
        <Wallet className="size-1/2" />
      )}
    </span>
  );
}
