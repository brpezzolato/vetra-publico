import { redirect } from 'next/navigation';
import { BenefitsPage } from '@/components/benefits-page';
import { pageUser } from '@/lib/supabase/page-user';
import { createClient } from '@/lib/supabase/server';

export default async function Benefits() {
  if (!(await pageUser(await createClient()))) redirect('/auth');
  return <BenefitsPage />;
}
