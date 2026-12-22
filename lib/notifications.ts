import { dateFormat } from '@/lib/intl-cache';
import {
  CreditCard,
  PiggyBank,
  ReceiptText,
  Repeat2,
  type LucideIcon,
} from 'lucide-react';

/* O que o sininho (components/notification-center.tsx) e a central
   (app/notificacoes) compartilham. */

export type Notice = {
  id: string;
  kind: 'expense' | 'earning' | 'reminder';
  title: string;
  body: string;
  href: string;
  /** De onde veio (`financial_entries:<id>`, `invoice:…`). */
  event_key?: string;
  created_at: string;
  read_at: string | null;
  archived_at: string | null;
};

/** Para onde a notificação pode levar (a mesma lista da regra do banco). */
export const NOTICE_DESTINATIONS = new Set([
  '/',
  '/financeiro',
  '/cofrinhos',
  '/configuracoes',
  '/faturas',
  '/assinaturas',
]);

/** Para onde o toque leva: a compra abre o detalhe dela em Lançamentos; o
    resto vai à tela do aviso. `null` = não abre nada. */
export function noticeTarget(
  notice: Pick<Notice, 'href' | 'event_key'>,
): string | null {
  const entry = /^financial_entries:([0-9a-f-]{36})$/.exec(
    notice.event_key ?? '',
  );
  if (entry) return `/financeiro?lancamento=${entry[1]}`;
  return NOTICE_DESTINATIONS.has(notice.href) ? notice.href : null;
}

export function noticeIcon(notice: Pick<Notice, 'kind' | 'href'>): LucideIcon {
  if (notice.kind === 'expense') return ReceiptText;
  if (notice.kind === 'earning') return PiggyBank;
  // Lembretes: assinatura a cobrar e fatura a vencer.
  return notice.href === '/assinaturas' ? Repeat2 : CreditCard;
}

const day = dateFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  timeZone: 'America/Sao_Paulo',
});
const time = dateFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

/** "15 de set., 10:19". */
export function noticeWhen(iso: string) {
  const date = new Date(iso);
  return `${day.format(date)}, ${time.format(date)}`;
}

/** Só a hora ("10:19"), para listas já separadas por dia. */
export function noticeTime(iso: string) {
  return time.format(new Date(iso));
}
