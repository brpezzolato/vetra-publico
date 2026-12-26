import { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import {
  monthTitle,
  type ExportGroup,
  type ExportReport,
} from './expense-export';
import { money } from './money';

/* PDF dos gastos, em A4: total, para onde foi (categoria e meio) e a lista por
   mês, na mesma ordem da tela. */

const INK: [number, number, number] = [17, 17, 17];
const MUTED: [number, number, number] = [107, 114, 128];
const LINE: [number, number, number] = [229, 231, 235];
const SOFT: [number, number, number] = [246, 246, 247];
const MARGIN = 14;

/** A Helvetica do PDF só tem letra latina: emoji sai, traço e aspas viram simples. */
export const pdfText = (text: string) =>
  text
    .normalize('NFC')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replaceAll('\u2026', '...')
    .replace(/[^\u0020-\u007E\u00A0-\u00FF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const shortDay = (day: string) => day.split('-').reverse().join('/');

export function expensesPdf(report: ExportReport): ArrayBuffer {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: 'Vetra - Seus gastos' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const inner = width - MARGIN * 2;
  const write = (
    text: string,
    x: number,
    y: number,
    {
      size = 10,
      bold = false,
      colour = INK,
      align = 'left' as 'left' | 'right',
    } = {},
  ) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...colour);
    doc.text(pdfText(text), x, y, { align });
  };
  /** Corta com "..." o que não cabe na largura. */
  const fit = (text: string, max: number, size: number) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    let value = pdfText(text);
    if (doc.getTextWidth(value) <= max) return value;
    while (value && doc.getTextWidth(`${value}...`) > max)
      value = value.slice(0, -1);
    return `${value.trimEnd()}...`;
  };

  // Marca (as três barras) e título.
  doc.setFillColor(200, 203, 209);
  doc.roundedRect(MARGIN, 18.4, 2, 3.6, 0.5, 0.5, 'F');
  doc.setFillColor(150, 155, 163);
  doc.roundedRect(MARGIN + 2.7, 16.4, 2, 5.6, 0.5, 0.5, 'F');
  doc.setFillColor(...INK);
  doc.roundedRect(MARGIN + 5.4, 14, 2, 8, 0.5, 0.5, 'F');
  write('Vetra', MARGIN + 9.6, 21.6, { size: 15, bold: true });
  write(`Gerado em ${report.createdAt}`, width - MARGIN, 21.4, {
    size: 8.5,
    colour: MUTED,
    align: 'right',
  });

  write('Seus gastos', MARGIN, 35, { size: 20, bold: true });
  write(fit(report.filters, inner, 10), MARGIN, 41, { colour: MUTED });

  // O total em destaque.
  doc.setFillColor(...INK);
  doc.roundedRect(MARGIN, 47, inner, 22, 4, 4, 'F');
  write(report.totalLabel, MARGIN + 6, 54.5, {
    size: 9,
    colour: [209, 213, 219],
  });
  write(money(report.total), MARGIN + 6, 63.5, {
    size: 19,
    bold: true,
    colour: [255, 255, 255],
  });
  if (report.hidden.gt(0)) {
    write('Fora das contas (não soma)', width - MARGIN - 6, 54.5, {
      size: 9,
      colour: [209, 213, 219],
      align: 'right',
    });
    write(money(report.hidden), width - MARGIN - 6, 63.5, {
      size: 13,
      bold: true,
      colour: [255, 255, 255],
      align: 'right',
    });
  }

  // Categoria e meio de pagamento, lado a lado, com barrinha.
  const half = (inner - 10) / 2;
  const top = 80;
  const groups = (title: string, list: ExportGroup[], x: number) => {
    if (!list.length) return top;
    write(title, x, top, { size: 11, bold: true });
    // Até 8; o resto vira "Outros", para caber na primeira página.
    const rest = list.slice(7);
    const shown =
      list.length > 8
        ? [
            ...list.slice(0, 7),
            {
              label: 'Todo o resto',
              total: rest.reduce(
                (sum, item) => sum.plus(item.total),
                report.total.times(0),
              ),
              share: rest.reduce((sum, item) => sum + item.share, 0),
            },
          ]
        : list;
    let y = top + 7;
    for (const item of shown) {
      const value = money(item.total);
      write(value, x + half, y, { size: 9, bold: true, align: 'right' });
      const free = half - doc.getTextWidth(pdfText(value)) - 4;
      write(fit(item.label, free, 9), x, y, { size: 9 });
      doc.setFillColor(...LINE);
      doc.roundedRect(x, y + 1.8, half, 1.4, 0.7, 0.7, 'F');
      const bar = Math.min(1, Math.max(0, item.share)) * half;
      if (bar > 0) {
        doc.setFillColor(...INK);
        const radius = Math.min(0.7, bar / 2);
        doc.roundedRect(x, y + 1.8, bar, 1.4, radius, radius, 'F');
      }
      y += 8.4;
    }
    return y;
  };
  const bottom = Math.max(
    groups('Por categoria', report.byCategory, MARGIN),
    groups('Por meio de pagamento', report.byAccount, MARGIN + half + 10),
  );

  // A lista, por mês (a parcela fica no mês da fatura, como na tela).
  const months = new Map<string, ExportReport['rows']>();
  for (const row of report.rows)
    months.set(row.month, [...(months.get(row.month) ?? []), row]);
  const body: RowInput[] = [];
  for (const [month, rows] of [...months].sort((a, b) =>
    b[0].localeCompare(a[0]),
  )) {
    const style = {
      fillColor: SOFT,
      fontStyle: 'bold' as const,
      fontSize: 9.5,
      textColor: INK,
    };
    body.push([
      { content: pdfText(monthTitle(month)), colSpan: 4, styles: style },
      {
        content: pdfText(
          money(
            rows.reduce(
              (sum, row) => sum.plus(row.counted),
              report.total.times(0),
            ),
          ),
        ),
        styles: { ...style, halign: 'right' },
      },
    ]);
    for (const [index, row] of rows.entries()) {
      // As parcelas vêm no fim do mês, como na tela.
      if (row.installment && !rows[index - 1]?.installment)
        body.push([
          {
            content: 'Parcelas',
            colSpan: 5,
            styles: { fontStyle: 'bold', fontSize: 8, textColor: MUTED },
          },
        ]);
      body.push([
        shortDay(row.day),
        pdfText(
          row.situation
            ? `${row.description} (${row.situation})`
            : row.description,
        ),
        pdfText(row.category),
        pdfText(row.account),
        // Dividida: a parte da pessoa, que é o que soma, como na tela.
        pdfText(money(row.share)),
      ]);
    }
  }
  autoTable(doc, {
    startY: bottom + 4,
    margin: { left: MARGIN, right: MARGIN, top: 16, bottom: 18 },
    head: [['Data', 'Descrição', 'Categoria', 'Meio de pagamento', 'Valor']],
    body,
    theme: 'plain',
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: INK,
      cellPadding: { top: 2.1, bottom: 2.1, left: 2.4, right: 2.4 },
      lineColor: LINE,
      lineWidth: { bottom: 0.2 },
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: INK,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      lineWidth: 0,
    },
    columnStyles: {
      0: { cellWidth: 21, textColor: MUTED },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 30 },
      3: { cellWidth: 40 },
      4: { cellWidth: 27, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (cell) => {
      if (cell.section === 'head' && cell.column.index === 4)
        cell.cell.styles.halign = 'right';
    },
  });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    write('Vetra', MARGIN, height - 9, { size: 8, colour: MUTED });
    write(`Página ${page} de ${pages}`, width - MARGIN, height - 9, {
      size: 8,
      colour: MUTED,
      align: 'right',
    });
  }
  return doc.output('arraybuffer');
}
