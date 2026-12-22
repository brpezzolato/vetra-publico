import type { Metadata } from 'next';
import { LegalContact, LegalPage } from '@/components/legal-page';

export const metadata: Metadata = { title: 'Termos de uso — Vetra' };

export default function TermsPage() {
  return (
    <LegalPage
      title="Termos de uso"
      updated="22 de dezembro de 2026"
      sections={[
        {
          title: 'O que o Vetra faz',
          body: (
            <p>
              É um caderno das suas finanças. Você anota bancos, gastos,
              faturas, assinaturas e cofrinhos, e o app soma e mostra. Ele não é
              um banco, não movimenta dinheiro, não paga contas e não tem
              ligação com os bancos que aparecem na lista. Os nomes e logos
              pertencem aos seus donos e servem só para você reconhecer cada um.
            </p>
          ),
        },
        {
          title: 'Os números são estimativas',
          body: (
            <p>
              Os valores vêm do que você digita. Rendimento, imposto, fatura e
              “quanto dá para gastar” são cálculos aproximados e não são
              recomendação de investimento nem de crédito. Antes de pagar ou
              decidir, confira no app do seu banco.
            </p>
          ),
        },
        {
          title: 'A sua conta',
          body: (
            <p>
              Use um e-mail seu, guarde a senha e não use o app para algo ilegal
              nem para tentar ver dados de outra pessoa. Uma conta que faça isso
              pode ser encerrada. O app é para maiores de 18 anos ou para quem
              tem autorização do responsável.
            </p>
          ),
        },
        {
          title: 'Disponibilidade',
          body: (
            <p>
              O app é oferecido como está e pode ficar fora do ar, mudar ou
              acabar. Se for acabar, haverá aviso para você exportar os seus
              dados antes. Nada aqui tira os direitos que a lei garante a você.
            </p>
          ),
        },
        {
          title: 'Contato',
          body: (
            <p>
              Dúvidas sobre estes termos: <LegalContact />. Vale a lei
              brasileira.
            </p>
          ),
        },
      ]}
    />
  );
}
