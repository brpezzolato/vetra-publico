import { notFound } from 'next/navigation';
import { BankDetailScreen } from '@/components/bank-detail';
import { isBankId } from '@/lib/banks';

// O extrato de uma conta, aberto pelos saldos da home (sem item no menu).
export default async function BankPage({
  params,
  searchParams,
}: {
  params: Promise<{ bank: string }>;
  searchParams: Promise<{ conta?: string | string[] }>;
}) {
  const [{ bank }, { conta }] = await Promise.all([params, searchParams]);
  if (!isBankId(bank)) notFound();
  const account = typeof conta === 'string' ? conta : null;
  return (
    <BankDetailScreen
      key={`${bank}:${account ?? ''}`}
      bank={bank}
      account={account}
    />
  );
}
