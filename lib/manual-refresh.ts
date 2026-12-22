type Refresh = () => void | Promise<unknown>;
// Só os cartões montados na tela se inscrevem; nenhum dado fica guardado aqui.
const listeners = new Set<Refresh>();

export function subscribeManualRefresh(refresh: Refresh) {
  // Função própria por inscrição: duas telas podem passar a mesma.
  const listener: Refresh = () => refresh();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Relê tudo o que está na tela. Lança se algum falhar. */
export async function refreshMountedWidgets() {
  const results = await Promise.allSettled(
    [...listeners].map((refresh) => Promise.resolve().then(refresh)),
  );
  const failed = results.find((result) => result.status === 'rejected');
  if (failed?.status === 'rejected') throw failed.reason;
}

/** O mesmo, sem lançar: depois de uma mudança feita no próprio Vetra. */
export async function refreshWidgetsOnce() {
  await refreshMountedWidgets().catch(() => undefined);
}
