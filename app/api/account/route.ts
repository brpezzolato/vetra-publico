import {
  errorResponse,
  HttpError,
  readJsonBounded,
  requireSameOrigin,
} from '@/lib/http-security';
import { securitySession } from '@/lib/security-server';
import { securityAdmin } from '@/lib/supabase/admin';

/**
 * Exclui a conta de quem está logado. Apagar o usuário no Auth apaga em
 * cascata tudo o que é dele (`on delete cascade` em todas as tabelas). Não há
 * volta: a tela pede para digitar o e-mail, e ele é conferido aqui de novo.
 */
export async function DELETE(request: Request) {
  try {
    requireSameOrigin(request);
    const { db, user } = await securitySession();
    const body = (await readJsonBounded(request, 1_024)) as {
      email?: unknown;
    };
    const typed =
      typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!user.email || typed !== user.email.toLowerCase())
      throw new HttpError(400, 'O e-mail não é o desta conta.');
    const { error } = await securityAdmin().auth.admin.deleteUser(user.id);
    if (error)
      throw new HttpError(503, 'Não foi possível excluir a conta agora.');
    await db.auth.signOut({ scope: 'local' }).catch(() => undefined);
    return Response.json(
      { deleted: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
