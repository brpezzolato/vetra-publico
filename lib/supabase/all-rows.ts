/** O PostgREST devolve no máximo 1000 linhas por pedido. */
const PAGE = 1000;

type Page<Row> = PromiseLike<{
  data: Row[] | null;
  error: { message: string } | null;
}>;

/** Todas as linhas de uma consulta, página a página. Lança se uma falhar. */
export async function allRows<Row>(
  page: (from: number, to: number) => Page<Row>,
): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}
