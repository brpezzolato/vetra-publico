import Image from 'next/image';
import { darkBankLogo } from '@/lib/banks';
import { cn } from '@/lib/utils';

/**
 * Logo de banco sem fundo. Os que são escuros têm uma versão clara para o tema
 * escuro (`-claro.png`). `inverted`: sobre um fundo ao contrário do tema, como
 * o chip ligado.
 */
export function BankLogo({
  src,
  size,
  className,
  inverted = false,
}: {
  src: string;
  size: number;
  className?: string;
  inverted?: boolean;
}) {
  const light = darkBankLogo(src);
  const image = (path: string, visibility?: string) => (
    <Image
      src={path}
      alt=""
      width={size}
      height={size}
      unoptimized
      loading="eager"
      decoding="sync"
      className={cn('vetra-image object-contain', className, visibility)}
    />
  );
  if (!light) return image(src);
  return (
    <>
      {image(inverted ? light : src, 'dark:hidden')}
      {image(inverted ? src : light, 'hidden dark:block')}
    </>
  );
}
