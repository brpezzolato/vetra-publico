import { VetraMark } from '@/components/vetra-mark';

export default function OfflinePage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6 text-foreground">
      <div className="max-w-sm text-center">
        <VetraMark className="mx-auto size-14" size="md" />
        <h1 className="mt-6 text-2xl font-semibold">Você está offline</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Conecte-se à internet para verificar sua sessão e acessar seus
          cofrinhos.
        </p>
      </div>
    </main>
  );
}
