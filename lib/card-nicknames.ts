// Apelido dos cartões (payment_cards.nickname): troca só o que se lê na tela.
// `account` segue como chave de lançamentos, faturas e banco: nunca compare
// nem grave o apelido.

export const NICKNAME_MAX = 40;
export const NICKNAMES_KEY = 'vetra:card-nicknames';

type NamedCard = { account: string; nickname?: string | null };

/** Conta → apelido, só de quem tem um. */
export function nicknamesOf(cards: NamedCard[]): Record<string, string> {
  return Object.fromEntries(
    cards.flatMap((card) => {
      const nickname = card.nickname?.trim();
      return nickname ? [[card.account, nickname]] : [];
    }),
  );
}

/** O nome para mostrar: o apelido ou, sem ele, o nome de sempre. */
export const displayCardName = (
  account: string,
  nicknames: Record<string, string>,
) =>
  Object.hasOwn(nicknames, account.trim())
    ? nicknames[account.trim()]
    : account;

/** Por que o apelido não serve, ou null. Dois cartões iguais confundiriam. */
export function nicknameError(
  value: string,
  account: string,
  cards: NamedCard[],
) {
  const name = value.trim().toLocaleLowerCase('pt-BR');
  if (!name) return null;
  if (value.trim().length > NICKNAME_MAX)
    return `O apelido tem no máximo ${NICKNAME_MAX} letras.`;
  const taken = cards.some(
    (card) =>
      card.account !== account &&
      [card.account, card.nickname ?? ''].some(
        (item) => item.trim().toLocaleLowerCase('pt-BR') === name,
      ),
  );
  return taken ? 'Outro cartão já usa esse nome.' : null;
}

const EMPTY: Record<string, string> = {};
let current: Record<string, string> | null = null;
const listeners = new Set<() => void>();

/** Os apelidos guardados no aparelho, para a tela não abrir com o nome antigo. */
export function readNicknames() {
  if (current) return current;
  if (typeof window === 'undefined') return EMPTY;
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(NICKNAMES_KEY) ?? '{}',
    );
    current =
      saved && typeof saved === 'object' && !Array.isArray(saved)
        ? (saved as Record<string, string>)
        : EMPTY;
  } catch {
    current = EMPTY;
  }
  return current;
}

export function writeNicknames(next: Record<string, string>) {
  if (JSON.stringify(next) === JSON.stringify(readNicknames())) return;
  current = next;
  try {
    localStorage.setItem(NICKNAMES_KEY, JSON.stringify(next));
  } catch {}
  listeners.forEach((listener) => listener());
}

/** Depois de salvar um cartão nas Configurações. */
export function setNickname(account: string, nickname: string | null) {
  const next = { ...readNicknames() };
  if (nickname) next[account] = nickname;
  else delete next[account];
  writeNicknames(next);
}

export function subscribeNicknames(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const noNicknames = () => EMPTY;
