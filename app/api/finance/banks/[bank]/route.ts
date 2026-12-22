import { isBankId } from '@/lib/banks';
import { loadBankDetail } from '@/lib/bank-detail-query';
import { errorResponse, HttpError } from '@/lib/http-security';
import { securitySession } from '@/lib/security-server';

const PERIODS = new Set([30, 60, 90]);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ bank: string }> },
) {
  try {
    const { bank } = await params;
    if (!isBankId(bank)) throw new HttpError(404, 'Banco não encontrado.');
    const search = new URL(request.url).searchParams;
    const days = Number(search.get('days') ?? 30);
    if (!PERIODS.has(days)) throw new HttpError(400, 'Período inválido.');
    const { db, user } = await securitySession();
    const detail = await loadBankDetail(
      db,
      user.id,
      { bank, name: search.get('conta') },
      days,
    );
    if (!detail) throw new HttpError(404, 'Conta não encontrada.');
    return Response.json(
      { detail },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
