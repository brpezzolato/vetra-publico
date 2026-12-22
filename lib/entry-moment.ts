import { dateFormat } from './intl-cache';

/** "AAAA-MM-DDTHH:MM" de um instante, na hora de São Paulo. */
export function localMinute(instant: Date | string = new Date()) {
  const parts = dateFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(instant));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

/**
 * O instante de um lançamento. Data e hora que a pessoa não mexeu valem o
 * agora exato, com os segundos: o saldo informado no mesmo minuto continua
 * antes do lançamento feito logo depois (lib/account-balance.ts).
 */
export const momentOf = (local: string, touched: boolean, now = new Date()) =>
  !touched || local === localMinute(now)
    ? now.toISOString()
    : new Date(`${local}:00-03:00`).toISOString();
