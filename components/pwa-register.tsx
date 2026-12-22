'use client';

import { useEffect, useState } from 'react';
import { isInstalledApp } from '@/lib/installed-app';

export function PwaRegister() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    // Purge legacy personal caches even while locked or signed out.
    try {
      localStorage.removeItem('vetra:dashboard-cache');
      sessionStorage.removeItem('vetra:bank-menu-cache');
    } catch {}
    const initialStatus = window.requestAnimationFrame(() =>
      setOffline(!navigator.onLine),
    );
    const online = () => setOffline(false);
    const offlineNow = () => setOffline(true);
    window.addEventListener('online', online);
    window.addEventListener('offline', offlineNow);
    const cleanup = () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offlineNow);
      window.cancelAnimationFrame(initialStatus);
    };
    if (!('serviceWorker' in navigator)) return cleanup;
    // Service worker só no app instalado. No navegador o Vetra é um site comum:
    // sem cache offline e sem aviso de versão nova; um registro antigo sai.
    if (!isInstalledApp()) {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) =>
          Promise.all(registrations.map((item) => item.unregister())),
        )
        .catch(() => undefined);
      return cleanup;
    }
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        if (registration.waiting) setWaiting(registration.waiting);
        registration.addEventListener('updatefound', () => {
          registration.installing?.addEventListener('statechange', () => {
            if (registration.waiting) setWaiting(registration.waiting);
          });
        });
        const check = () => void registration.update();
        window.addEventListener('focus', check);
      })
      .catch(() => undefined);
    return cleanup;
  }, []);

  if (!offline && !waiting) return null;
  return (
    <div className="vetra-glass-pane vetra-glass-bar fixed inset-x-3 z-[100] mx-auto flex max-w-md items-center justify-between gap-3 p-3 text-sm [bottom:calc(env(safe-area-inset-bottom)+12px)]">
      <span>
        {offline
          ? 'Você está offline. Conecte-se para acessar seus dados.'
          : 'Uma nova versão da Vetra está disponível.'}
      </span>
      {waiting && !offline && (
        <button
          className="shrink-0 rounded-lg bg-foreground px-3 py-2 text-xs font-medium text-background"
          onClick={() => waiting.postMessage({ type: 'SKIP_WAITING' })}
        >
          Atualizar
        </button>
      )}
    </div>
  );
}
