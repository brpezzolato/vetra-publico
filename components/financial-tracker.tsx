'use client';

import Link from '@/components/navigation-link';
import { useLinkStatus } from 'next/link';
import { useResumeRefresh } from '@/lib/use-resume-refresh';
import { AppHeader } from '@/components/app-header';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  LoaderCircle,
  PiggyBank,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Tag,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { GroupedRow, GroupedSection, RowIcon } from '@/components/grouped-list';
import type { FinancialEntry } from '@/lib/financial-tracker';
import { createClient } from '@/lib/supabase/client';
import { loadFinancialEntries } from '@/lib/financial-entries-query';
import { sortPaymentCardsByUsage, type PaymentCard } from '@/lib/payment-cards';
import { AccountSettings } from '@/components/account-settings';
import { BankSettings } from '@/components/bank-settings';
import { VaultVisibilitySettings } from '@/components/vault-visibility-settings';
import { CategorySettings } from '@/components/custom-categories';
import { ExpenseAssistant } from '@/components/expense-assistant';
import { Button } from '@/components/ui/button';
import { BiometricLockSettings } from '@/components/biometric-lock-settings';
import { NavigationBackButton } from '@/components/navigation-back-button';

/* Linha tocável: escurece enquanto o dedo está nela. */
const PRESSABLE = 'transition-colors duration-100 active:bg-muted/70';

/* Seta da linha que leva a outra tela: vira um círculo girando enquanto a
   tela nova carrega, para o toque ter resposta ali mesmo. Fica dentro do
   Link (o `useLinkStatus` só funciona assim), por cima do espaço da seta. */
function PendingChevron() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-muted-foreground"
    >
      {pending ? (
        <LoaderCircle className="size-4 animate-spin" />
      ) : (
        <ChevronRight className="size-4 opacity-60" />
      )}
    </span>
  );
}

function SectionLoading() {
  return (
    <output className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      Carregando…
    </output>
  );
}

export function FinancialTracker({
  userId,
  initialCards,
  initialError,
}: {
  userId: string;
  initialCards: PaymentCard[];
  initialError: string;
}) {
  const supabase = useMemo(() => createClient(), []);
  /* Os lançamentos só servem às seções de cartões e categorias; buscar todos
     no servidor deixava a tela lenta para abrir. Vêm depois, no aparelho. */
  const [entries, setEntries] = useState<FinancialEntry[] | null>(null);
  const [cards, setCards] = useState(initialCards);
  const [error, setError] = useState(initialError);
  const expenseEntries = useMemo(
    () => (entries ?? []).filter((entry) => entry.entry_type === 'expense'),
    [entries],
  );
  const sortedCards = useMemo(
    () =>
      sortPaymentCardsByUsage(
        cards,
        expenseEntries.map((entry) => entry.account),
      ),
    [cards, expenseEntries],
  );
  const reload = useCallback(async () => {
    const [entryResult, cardResult] = await Promise.all([
      loadFinancialEntries(supabase, { includeExcluded: true }),
      supabase.from('payment_cards').select('*').order('account'),
    ]);
    if (entryResult.error || cardResult.error)
      throw entryResult.error ?? cardResult.error;
    setEntries((entryResult.data ?? []) as FinancialEntry[]);
    setCards((cardResult.data ?? []) as PaymentCard[]);
  }, [supabase]);

  useEffect(() => {
    let cancelled = false;
    loadFinancialEntries(supabase, { includeExcluded: true }).then(
      ({ data }) => {
        if (!cancelled) setEntries((data ?? []) as FinancialEntry[]);
      },
      () => {
        if (!cancelled) setEntries([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const refresh = useCallback(() => {
    return reload()
      .then(() => setError(''))
      .catch(() => setError('Não foi possível atualizar. Tente novamente.'));
  }, [reload]);
  useResumeRefresh(refresh);

  const searchParams = useSearchParams();
  const section = SECTIONS.find(
    (item) => item.key === searchParams.get('secao'),
  );
  // Veio do índice? Então o "Configurações" do topo desfaz o passo (como o
  // voltar do sistema) em vez de empilhar outra entrada no histórico.
  const [fromIndex, setFromIndex] = useState(false);
  /* Trocar de seção não vai ao servidor: o histórico do navegador muda e o
     Next atualiza o `useSearchParams` na hora. Antes era `router.push`, que
     refazia a página inteira no servidor a cada toque. */
  const go = (key: SectionKey) => {
    setFromIndex(true);
    window.history.pushState(null, '', `/configuracoes?secao=${key}`);
    window.scrollTo(0, 0);
  };
  const backToIndex = () => {
    if (fromIndex) window.history.back();
    else window.history.replaceState(null, '', '/configuracoes');
    window.scrollTo(0, 0);
  };
  const views: Record<SectionKey, React.ReactNode> = {
    bancos: <BankSettings onChanged={reload} />,
    cofrinhos: <VaultVisibilitySettings />,
    'minhas-categorias': <CategorySettings />,
    categorias: !entries ? (
      <SectionLoading />
    ) : (
      <ExpenseAssistant
        settings
        userId={userId}
        entries={expenseEntries}
        cards={sortedCards}
        onChanged={reload}
      />
    ),
    seguranca: <BiometricLockSettings />,
    conta: <AccountSettings />,
  };

  const row = (item: Section) => (
    <GroupedRow
      key={item.key}
      className={PRESSABLE}
      icon={<RowIcon icon={item.icon} />}
      title={
        <button
          type="button"
          onClick={() => go(item.key)}
          className="block w-full text-left after:absolute after:inset-0 after:content-['']"
        >
          {item.title}
        </button>
      }
      subtitle={item.hint}
      trailing={
        <ChevronRight
          className="size-4 text-muted-foreground opacity-60"
          aria-hidden="true"
        />
      }
    />
  );

  const linkRow = (
    href: string,
    title: string,
    hint: string,
    icon: LucideIcon,
  ) => (
    <GroupedRow
      className={PRESSABLE}
      icon={<RowIcon icon={icon} />}
      title={
        <Link
          href={href}
          className="block after:absolute after:inset-0 after:content-['']"
        >
          {title}
          <PendingChevron />
        </Link>
      }
      subtitle={hint}
      trailing={<span className="size-4 shrink-0" aria-hidden="true" />}
    />
  );

  return (
    <main className="min-h-dvh bg-background pb-28">
      <AppHeader onRefresh={refresh} />
      <div className="app-container mx-auto max-w-2xl pt-4 md:pt-8">
        {section ? (
          <Button variant="glass" className="mb-4" onClick={backToIndex}>
            <ChevronLeft />
            Configurações
          </Button>
        ) : (
          <NavigationBackButton className="mb-4" />
        )}
        <h1 className="text-[34px] leading-none font-bold tracking-[-0.02em]">
          {section?.title ?? 'Configurações'}
        </h1>
        <p className="mt-2 mb-7 text-[15px] text-muted-foreground">
          {section?.description ??
            'Bancos, categorias, segurança e a sua conta.'}
        </p>
        {error && (
          <p
            role="alert"
            className="mb-5 rounded-2xl bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        {section ? (
          <div className="space-y-4 *:mt-0">{views[section.key]}</div>
        ) : (
          <>
            <GroupedSection title="Seu dinheiro">
              {SECTIONS.filter((item) => item.group === 'dinheiro').map(row)}
            </GroupedSection>
            <GroupedSection title="Categorias">
              {SECTIONS.filter((item) => item.group === 'categorias').map(row)}
            </GroupedSection>
            <GroupedSection title="Avisos e segurança">
              {linkRow(
                '/notificacoes',
                'Notificações',
                'Vencimentos, assinaturas e parcelas',
                Bell,
              )}
              {SECTIONS.filter((item) => item.group === 'seguranca').map(row)}
            </GroupedSection>
            <GroupedSection title="Conta e privacidade">
              {SECTIONS.filter((item) => item.group === 'conta').map(row)}
              {linkRow(
                '/privacidade',
                'Privacidade',
                'O que é guardado e quem vê',
                ShieldCheck,
              )}
              {linkRow(
                '/termos',
                'Termos de uso',
                'As regras do app',
                FileText,
              )}
            </GroupedSection>
          </>
        )}
      </div>
    </main>
  );
}

type SectionKey =
  | 'bancos'
  | 'cofrinhos'
  | 'minhas-categorias'
  | 'categorias'
  | 'seguranca'
  | 'conta';

type Section = {
  key: SectionKey;
  group: 'dinheiro' | 'categorias' | 'seguranca' | 'conta';
  title: string;
  hint: string;
  description: string;
  icon: LucideIcon;
};

/* Configurações como os Ajustes do iPhone: a primeira tela é um índice; cada
   linha abre a sua seção (`?secao=`), e o voltar do sistema volta ao índice. */
const SECTIONS: Section[] = [
  {
    key: 'bancos',
    group: 'dinheiro',
    title: 'Bancos e cartões',
    hint: 'Contas, saldos, limites e datas da fatura',
    description: 'Adicione, ajuste ou remova cada conta e cartão.',
    icon: CreditCard,
  },
  {
    key: 'cofrinhos',
    group: 'dinheiro',
    title: 'Onde cada cofrinho aparece',
    hint: 'Telas e totais de cada cofrinho',
    description: 'Em que telas cada cofrinho aparece e entra no total.',
    icon: PiggyBank,
  },
  {
    key: 'minhas-categorias',
    group: 'categorias',
    title: 'Categorias',
    hint: 'Crie as suas ou veja todas',
    description: 'As categorias que você pode dar a cada gasto.',
    icon: Tag,
  },
  {
    key: 'categorias',
    group: 'categorias',
    title: 'Nomes e categorias automáticas',
    hint: 'Regras para o que você lança',
    description: 'Como cada lugar ganha nome e categoria.',
    icon: Sparkles,
  },
  {
    key: 'seguranca',
    group: 'seguranca',
    title: 'Bloqueio do app',
    hint: 'Face ID para abrir o Vetra',
    description: 'Quem consegue abrir o Vetra neste aparelho.',
    icon: ScanFace,
  },
  {
    key: 'conta',
    group: 'conta',
    title: 'Sua conta',
    hint: 'Nome, senha, dados e sair',
    description: 'O e-mail com que você entra e os seus dados.',
    icon: UserRound,
  },
];
