import type { ReactNode } from 'react';
import { NavigationBackButton } from '@/components/navigation-back-button';

/** Página de texto corrido: privacidade e termos. */
export function LegalPage({
  title,
  updated,
  sections,
}: {
  title: string;
  updated: string;
  sections: { title: string; body: ReactNode }[];
}) {
  return (
    <main className="min-h-dvh bg-background pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[max(3rem,env(safe-area-inset-bottom))] text-foreground">
      <div className="app-container">
        <div className="mx-auto max-w-2xl">
          <NavigationBackButton className="mb-6" />
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Atualizado em {updated}
          </p>
          {sections.map((section) => (
            <section key={section.title} className="mt-8">
              <h2 className="text-lg font-semibold">{section.title}</h2>
              <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-muted-foreground [&_li]:ml-5 [&_li]:list-disc">
                {section.body}
              </div>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}

/** Contato público do responsável; vem do ambiente, não do código. */
export function LegalContact() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return email ? (
    <a href={`mailto:${email}`} className="text-foreground underline">
      {email}
    </a>
  ) : (
    <>o responsável pelo app, no canal em que você o conheceu</>
  );
}
