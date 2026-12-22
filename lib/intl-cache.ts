/*
 * Formatadores de data e número reaproveitados. Criar um `Intl.DateTimeFormat`
 * ou `Intl.NumberFormat` custa ~0,1 ms, e o app fazia isso a cada linha de
 * lista, a cada dia do calendário (09/12/2026: a compra a chegar levava 1,2 s
 * só nisso). Mesma API do `new Intl.*`, guardado por idioma e opções.
 */
const dates = new Map<string, Intl.DateTimeFormat>();
const numbers = new Map<string, Intl.NumberFormat>();

export function dateFormat(
  locale?: string,
  options?: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = `${locale ?? ''}|${JSON.stringify(options ?? {})}`;
  let format = dates.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options);
    dates.set(key, format);
  }
  return format;
}

export function numberFormat(
  locale?: string,
  options?: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  const key = `${locale ?? ''}|${JSON.stringify(options ?? {})}`;
  let format = numbers.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, options);
    numbers.set(key, format);
  }
  return format;
}
