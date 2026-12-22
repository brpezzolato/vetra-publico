import type { ComponentProps, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/* Lista agrupada no jeito do iPhone (Ajustes): título da seção em cima,
   cartão com linhas separadas por fio que começa depois do ícone, nota
   embaixo. Usada em Configurações, Notificações e afins. */

export function GroupedSection({
  title,
  footer,
  action,
  className,
  children,
}: {
  title?: ReactNode;
  footer?: ReactNode;
  /** Ação discreta à direita do título (ex.: "Editar"). */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn('mt-7 first:mt-0', className)}>
      {(title || action) && (
        <div className="mb-2 flex min-h-6 items-end justify-between gap-3 px-4">
          {title && (
            <h2 className="text-[13px] font-medium text-muted-foreground">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      <div className="overflow-clip rounded-[22px] bg-card ring-1 ring-border/60">
        {children}
      </div>
      {footer && (
        <p className="mt-2 px-4 text-[13px] leading-snug text-muted-foreground">
          {footer}
        </p>
      )}
    </section>
  );
}

/* Ícone de linha monocromático, sem quadradinho colorido: o app é
   minimalista. Não volte com fundo de cor. */
export function RowIcon({
  icon: Icon,
  className,
}: {
  icon: LucideIcon;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-6 shrink-0 place-items-center text-muted-foreground',
        className,
      )}
    >
      <Icon className="size-5" strokeWidth={1.75} />
    </span>
  );
}

/**
 * Uma linha: ícone, título e detalhe; à direita, valor/controle/seta.
 * O fio de baixo começa no texto (depois do ícone), como no iOS.
 */
export function GroupedRow({
  icon,
  title,
  subtitle,
  trailing,
  className,
  children,
  ...props
}: {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  children?: ReactNode;
} & Omit<ComponentProps<'div'>, 'title'>) {
  return (
    <div
      className={cn(
        'relative flex min-h-13 items-center gap-4 pl-4 not-last:[&>[data-row-body]]:shadow-[inset_0_-1px_0_var(--border)]',
        className,
      )}
      {...props}
    >
      {icon}
      <div
        data-row-body
        className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-4"
      >
        <div className="min-w-0 flex-1">
          <div className="text-[15px] leading-snug">{title}</div>
          {subtitle && (
            <div className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
              {subtitle}
            </div>
          )}
          {children}
        </div>
        {trailing}
      </div>
    </div>
  );
}
