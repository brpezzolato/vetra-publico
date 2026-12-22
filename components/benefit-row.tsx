import Link from '@/components/navigation-link';
import { GroupedRow } from '@/components/grouped-list';
import { PaymentCardIcon } from '@/components/payment-card-icon';
import { Private } from '@/components/private-value';
import { bankName, type BankId } from '@/lib/banks';
import { benefitName, type BenefitType } from '@/lib/benefits';
import { money } from '@/lib/money';

export type BenefitBalance = {
  /** Nome da conta, como vai nos lançamentos. */
  key: string;
  bank: BankId;
  type: BenefitType;
  balance: number;
};

/** Um saldo de benefício; a linha toda abre o extrato. */
export function BenefitRow({
  benefit,
  action,
}: {
  benefit: BenefitBalance;
  action?: React.ReactNode;
}) {
  const { key, bank, type, balance } = benefit;
  return (
    <GroupedRow
      icon={<PaymentCardIcon bankId={bank} size="row" />}
      title={
        <Link
          href={`/bancos/${bank}?conta=${encodeURIComponent(key)}`}
          aria-label={`${key}: abrir extrato`}
          className="block truncate after:absolute after:inset-0 after:content-['']"
        >
          {benefitName(type)}
        </Link>
      }
      // Fora do acervo, ou renomeado, o nome da conta diz mais que "Outro".
      subtitle={
        <span className="block truncate">
          {bank === 'other' ? key : bankName(bank)}
        </span>
      }
      trailing={
        <>
          <span className="shrink-0 text-[15px] font-medium tabular-nums">
            <Private>{money(balance)}</Private>
          </span>
          {action}
        </>
      }
    />
  );
}
