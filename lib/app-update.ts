/**
 * "Atualizar o app" (Ctrl+F5): busca o service worker novo e o ativa, apaga os
 * caches e recarrega. Não muda o ícone do iOS.
 *
 * Não desregistra mais o service worker: desregistrar apaga a inscrição dos
 * avisos do celular, e era um dos motivos de eles "desligarem sozinhos"
 * (19/12/2026, lib/push-keepalive.ts).
 */
export async function updateApp() {
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map((registration) =>
          registration.update().catch(() => undefined),
        ),
      );
      for (const registration of registrations)
        registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } finally {
    window.location.reload();
  }
}
