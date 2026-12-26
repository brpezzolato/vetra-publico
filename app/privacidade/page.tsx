import type { Metadata } from 'next';
import { LegalContact, LegalPage } from '@/components/legal-page';

export const metadata: Metadata = { title: 'Privacidade — Vetra' };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Política de privacidade"
      updated="24 de dezembro de 2026"
      sections={[
        {
          title: 'O que é guardado',
          body: (
            <>
              <ul>
                <li>
                  O seu e-mail, a senha, que fica cifrada, e o seu nome, se você
                  informar.
                </li>
                <li>
                  O que você digita: bancos, apelidos dos cartões, saldos,
                  limites, compras, entradas, assinaturas, pagamentos, cofrinhos
                  e as categorias que você cria.
                </li>
                <li>
                  As suas preferências e, se você ligar o bloqueio, a chave
                  pública do Face ID ou da digital. A sua biometria nunca sai do
                  aparelho.
                </li>
              </ul>
              <p>
                O Vetra não se conecta ao seu banco e não pede agência, conta,
                número de cartão, CPF nem senha de banco. Não digite esses dados
                nas descrições.
              </p>
            </>
          ),
        },
        {
          title: 'Para que serve',
          body: (
            <p>
              Só para mostrar as suas contas a você: saldos, faturas, resumos e
              lembretes. Os seus dados não são vendidos, não viram anúncio e não
              são usados por inteligência artificial.
            </p>
          ),
        },
        {
          title: 'Onde fica e quem vê',
          body: (
            <>
              <p>
                Os dados ficam no Supabase (banco de dados e login), o app roda
                na Vercel (hospedagem) e os códigos de acesso são enviados pelo
                Gmail, do Google, que recebe só o seu e-mail e o código. Essas
                empresas podem guardar os dados fora do Brasil. Os servidores
                registram dados técnicos de acesso, como o endereço IP, por
                segurança.
              </p>
              <p>
                Cada conta só enxerga o que é dela. O responsável pelo app tem
                acesso técnico ao banco de dados e só o usa para manter o
                serviço, corrigir um problema ou cumprir a lei.
              </p>
            </>
          ),
        },
        {
          title: 'Cookies',
          body: (
            <p>
              Só os necessários para manter você conectado e lembrar o tema,
              claro ou escuro, neste aparelho. Não há cookies de propaganda nem
              de rastreamento.
            </p>
          ),
        },
        {
          title: 'Por quanto tempo',
          body: (
            <p>
              Enquanto a conta existir. Em Configurações, Sua conta, você limpa
              o que lançou ou exclui a conta inteira, na hora. Cópias de
              segurança do provedor podem levar alguns dias para expirar.
            </p>
          ),
        },
        {
          title: 'Os seus direitos',
          body: (
            <>
              <p>
                Pela Lei Geral de Proteção de Dados (LGPD), você pode ver,
                corrigir, exportar e apagar os seus dados e retirar o seu
                consentimento. No app: edite qualquer lançamento, exporte os
                gastos em Gastos e exclua a conta em Configurações.
              </p>
              <p>
                Para o resto, ou para falar sobre privacidade, procure{' '}
                <LegalContact />.
              </p>
            </>
          ),
        },
        {
          title: 'Mudanças',
          body: (
            <p>
              Se algo importante mudar aqui, a data no topo muda e o app avisa
              antes de valer.
            </p>
          ),
        },
      ]}
    />
  );
}
