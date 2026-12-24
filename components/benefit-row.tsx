import Link from '@/components/navigation-link';
import { useCardName } from '@/components/card-name';
import { GroupedRow } from '@/components/grouped-list';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { Private } from '@/components/private-value';
import { bankName } from '@/lib/banks';
import type { BenefitBalance } from '@/lib/benefit-cycle';
import { benefitName } from '@/lib/benefits';
import { money } from '@/lib/money';

/** Um saldo de benefício na home; a linha toda abre a tela da empresa. */
export function BenefitRow({ benefit }: { benefit: BenefitBalance }) {
  const { key, bank, type, balance, group, today } = benefit;
  const name = useCardName()(key);
  return (
    <GroupedRow
      icon={<PaymentCardIcon bankId={bank} size="row" />}
      title={
        <Link
          href={`/beneficios?empresa=${encodeURIComponent(group)}`}
          aria-label={`${name}: abrir benefício`}
          className="block truncate after:absolute after:inset-0 after:content-['']"
        >
          {/* Fora do acervo, o nome da conta diz mais que "Outro". */}
          {name !== key || bank === 'other'
            ? name
            : `${bankName(bank)} ${benefitName(type)}`}
        </Link>
      }
      subtitle={
        <span className="block truncate tabular-nums">
          {today.over ? 'Hoje passou ' : 'Hoje dá '}
          <Private>
            {money(today.over ? today.spent - today.allowance : today.left)}
          </Private>
          {/* Até a véspera do depósito. */}
          {` · até ${today.until.slice(8, 10)}/${today.until.slice(5, 7)}`}
        </span>
      }
      trailing={
        <span className="shrink-0 text-[15px] font-medium tabular-nums">
          <Private>{money(balance)}</Private>
        </span>
      }
    />
  );
}
