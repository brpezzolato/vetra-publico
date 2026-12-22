import Image from 'next/image';
import { Wallet } from 'lucide-react';
import { bankLogoOf } from '@/lib/banks';
import type { PaymentMethodId } from '@/lib/payment-cards';
import { cn } from '@/lib/utils';

const SIZES = {
  xs: { box: 'size-4 rounded-[5px]', px: 16 },
  sm: { box: 'size-6 rounded-md', px: 24 },
  /** Redondo, para a pílula de saldo da home. */
  pill: { box: 'size-9 rounded-full', px: 36 },
  md: { box: 'size-10 rounded-[11px]', px: 40 },
  lg: { box: 'size-16 rounded-2xl', px: 64 },
} as const;

/**
 * O logo do banco de um cartão ou conta, num quadrado de cantos arredondados.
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
        'relative grid shrink-0 place-items-center overflow-hidden bg-muted text-muted-foreground',
        box,
      )}
    >
      {logo ? (
        <Image
          src={logo}
          alt=""
          width={px}
          height={px}
          unoptimized
          loading="eager"
          decoding="sync"
          className={
            bankId === 'pix'
              ? 'size-3/5 object-contain'
              : 'size-full object-cover'
          }
        />
      ) : (
        <Wallet className="size-1/2" />
      )}
      {/* Fio na borda: logo de fundo branco no tema claro e preto no escuro. */}
      <span className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-foreground/10 ring-inset" />
    </span>
  );
}
