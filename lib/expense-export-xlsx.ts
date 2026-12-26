import { strToU8, zipSync } from 'fflate';
import {
  monthTitle,
  type ExportGroup,
  type ExportReport,
} from './expense-export';

/* Planilha dos gastos (.xlsx) escrita à mão: um .xlsx é um zip de XML, e as
   bibliotecas prontas trazem dependência vulnerável ou não estilizam. Duas
   abas: "Gastos" (lista com filtro, cabeçalho fixo e total que acompanha o
   filtro) e "Resumo" (categoria, meio de pagamento e mês, com barrinhas).
   Data, hora e dinheiro saem como número de verdade, não como texto. */

const escapeXml = (text: string) =>
  text
    // XML 1.0 não aceita caractere de controle.
    // oxlint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** Dia do Excel: dias desde 30/12/1899. */
const serialDay = (day: string) =>
  Date.parse(`${day}T00:00:00Z`) / 86_400_000 + 25_569;
const serialTime = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours * 60 + minutes) / 1440;
};

const INK = 'FF111111';
const MUTED = 'FF6B7280';
const STRIPE = 'FFF6F6F7';
const LINE = 'FFE5E7EB';

type Style = {
  font?: 'body' | 'bold' | 'muted' | 'title' | 'header' | 'band' | 'section';
  fill?: 'ink' | 'stripe';
  border?: 'line' | 'top';
  format?: 'money' | 'date' | 'time' | 'percent';
  align?: 'left' | 'center' | 'right';
  wrap?: boolean;
};

const FONTS: Record<NonNullable<Style['font']>, [number, string, boolean]> = {
  body: [11, INK, false],
  bold: [11, INK, true],
  muted: [10, MUTED, false],
  title: [18, 'FFFFFFFF', true],
  header: [11, 'FFFFFFFF', true],
  band: [10, 'FFD1D5DB', false],
  section: [13, INK, true],
};
const FONT_KEYS = Object.keys(FONTS) as NonNullable<Style['font']>[];
const FILL_KEYS = ['ink', 'stripe'] as const;
const BORDER_KEYS = ['line', 'top'] as const;
const FORMATS = {
  money: [164, '"R$" #,##0.00;[Red]-"R$" #,##0.00'],
  date: [165, 'dd/mm/yyyy'],
  time: [166, 'hh:mm'],
  percent: [167, '0.0%'],
} as const;

/** Junta os estilos usados e devolve o número de cada um. */
function styleBook() {
  const xfs = [
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
  ];
  const known = new Map<string, number>();
  return {
    id(style: Style) {
      const font = FONT_KEYS.indexOf(style.font ?? 'body');
      const fill = style.fill ? FILL_KEYS.indexOf(style.fill) + 2 : 0;
      const border = style.border ? BORDER_KEYS.indexOf(style.border) + 1 : 0;
      const format = style.format ? FORMATS[style.format][0] : 0;
      const xml = `<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${
        style.align === 'center'
          ? ' horizontal="center"'
          : ` horizontal="${style.align ?? 'left'}" indent="1"`
      }${style.wrap ? ' wrapText="1"' : ''}/></xf>`;
      const found = known.get(xml);
      if (found !== undefined) return found;
      known.set(xml, xfs.length);
      xfs.push(xml);
      return xfs.length - 1;
    },
    xml() {
      const solid = (colour: string) =>
        `<fill><patternFill patternType="solid"><fgColor rgb="${colour}"/><bgColor indexed="64"/></patternFill></fill>`;
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="${Object.keys(FORMATS).length}">${Object.values(
        FORMATS,
      )
        .map(
          ([id, code]) =>
            `<numFmt numFmtId="${id}" formatCode="${escapeXml(code)}"/>`,
        )
        .join('')}</numFmts><fonts count="${FONT_KEYS.length}">${FONT_KEYS.map(
        (key) => {
          const [size, colour, bold] = FONTS[key];
          return `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="${colour}"/><name val="Calibri"/><family val="2"/></font>`;
        },
      ).join(
        '',
      )}</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${solid(INK)}${solid(STRIPE)}</fills><borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="${LINE}"/></bottom><diagonal/></border><border><left/><right/><top style="medium"><color rgb="${INK}"/></top><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    },
  };
}

type Cell = {
  value?: string | number;
  formula?: string;
  style: Style;
};

const column = (index: number) => String.fromCharCode(65 + index);

/** Texto repetido fica uma vez só na tabela de textos do arquivo. */
function textBook() {
  const ids = new Map<string, number>();
  return {
    id(text: string) {
      const found = ids.get(text);
      if (found !== undefined) return found;
      ids.set(text, ids.size);
      return ids.size - 1;
    },
    xml: () =>
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" uniqueCount="${ids.size}">${[
        ...ids.keys(),
      ]
        .map(
          (text) => `<si><t xml:space="preserve">${escapeXml(text)}</t></si>`,
        )
        .join('')}</sst>`,
  };
}

const COLUMNS: { title: string; width: number; align?: Style['align'] }[] = [
  { title: 'Data', width: 13, align: 'center' },
  { title: 'Hora', width: 8, align: 'center' },
  { title: 'Descrição', width: 38 },
  { title: 'Categoria', width: 18 },
  { title: 'Meio de pagamento', width: 26 },
  { title: 'Valor', width: 16, align: 'right' },
  { title: 'Sua parte', width: 16, align: 'right' },
  { title: 'Situação', width: 26 },
  { title: 'Mês', width: 20 },
  { title: 'Observação', width: 34 },
];

export function expensesXlsx(report: ExportReport): Uint8Array<ArrayBuffer> {
  const styles = styleBook();
  const texts = textBook();

  const rowXml = (number: number, cells: (Cell | null)[], height: number) =>
    `<row r="${number}" ht="${height}" customHeight="1">${cells
      .map((cell, index) => {
        if (!cell) return '';
        const at = `r="${column(index)}${number}" s="${styles.id(cell.style)}"`;
        if (cell.formula)
          return `<c ${at}><f>${escapeXml(cell.formula)}</f><v>${cell.value ?? 0}</v></c>`;
        if (cell.value === undefined || cell.value === '') return `<c ${at}/>`;
        return typeof cell.value === 'number'
          ? `<c ${at}><v>${cell.value}</v></c>`
          : `<c ${at} t="s"><v>${texts.id(cell.value)}</v></c>`;
      })
      .join('')}</row>`;

  /** Faixa preta do topo: título e, embaixo, filtros e data. */
  const band = (title: string, width: number) => {
    const fillRow = (first: Cell): Cell[] => [
      first,
      ...Array.from({ length: width - 1 }, () => ({ style: first.style })),
    ];
    return [
      rowXml(
        1,
        fillRow({ value: title, style: { font: 'title', fill: 'ink' } }),
        34,
      ),
      rowXml(
        2,
        fillRow({
          value: `${report.filters}  ·  Gerado em ${report.createdAt}`,
          style: { font: 'band', fill: 'ink' },
        }),
        22,
      ),
    ];
  };

  const sheet = ({
    rows,
    widths,
    merges,
    freeze,
    filter,
    after = '',
    landscape = false,
  }: {
    rows: string[];
    widths: number[];
    merges: string[];
    freeze: number;
    filter?: string;
    after?: string;
    landscape?: boolean;
  }) =>
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="${freeze}" topLeftCell="A${freeze + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${freeze + 1}" sqref="A${freeze + 1}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/><cols>${widths
      .map(
        (width, index) =>
          `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
      )
      .join('')}</cols><sheetData>${rows.join('')}</sheetData>${
      filter ? `<autoFilter ref="${filter}"/>` : ''
    }<mergeCells count="${merges.length}">${merges
      .map((ref) => `<mergeCell ref="${ref}"/>`)
      .join(
        '',
      )}</mergeCells>${after}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;

  // Aba "Gastos".
  const first = 4;
  const last = first + report.rows.length - 1;
  const sum = (key: 'amount' | 'share') =>
    report.rows
      .reduce((total, row) => total.plus(row[key]), report.total.times(0))
      .toNumber();
  const total = (letter: string, value: number): Cell => ({
    // 109: soma só o que o filtro da planilha deixa à vista.
    formula: `SUBTOTAL(109,${letter}${first}:${letter}${last})`,
    value,
    style: { font: 'bold', border: 'top', format: 'money', align: 'right' },
  });
  const blankTotal: Cell = { style: { font: 'bold', border: 'top' } };
  const list = [
    ...band('Vetra  ·  Seus gastos', COLUMNS.length),
    rowXml(
      3,
      COLUMNS.map(({ title, align }) => ({
        value: title,
        style: { font: 'header', fill: 'ink', align },
      })),
      26,
    ),
    ...report.rows.map((row, index) => {
      const base: Style = {
        border: 'line',
        ...(index % 2 ? { fill: 'stripe' as const } : {}),
      };
      return rowXml(
        first + index,
        [
          {
            value: serialDay(row.day),
            style: { ...base, format: 'date', align: 'center' },
          },
          {
            value: serialTime(row.time),
            style: { ...base, font: 'muted', format: 'time', align: 'center' },
          },
          { value: row.description, style: { ...base, font: 'bold' } },
          { value: row.category, style: base },
          { value: row.account, style: base },
          {
            value: row.amount.toNumber(),
            style: { ...base, format: 'money', align: 'right' },
          },
          {
            value: row.share.toNumber(),
            style: { ...base, format: 'money', align: 'right' },
          },
          { value: row.situation, style: { ...base, font: 'muted' } },
          { value: monthTitle(row.month), style: { ...base, font: 'muted' } },
          { value: row.notes, style: { ...base, font: 'muted', wrap: true } },
        ],
        22,
      );
    }),
    rowXml(
      last + 1,
      [
        {
          value: 'Soma das linhas à vista',
          style: { font: 'bold', border: 'top' },
        },
        blankTotal,
        blankTotal,
        blankTotal,
        blankTotal,
        total('F', sum('amount')),
        total('G', sum('share')),
        blankTotal,
        blankTotal,
        blankTotal,
      ],
      26,
    ),
  ];

  // Aba "Resumo".
  const summary = band('Vetra  ·  Resumo', 3);
  const bars: string[] = [];
  let line = 4;
  const figure = (label: string, value: number, strong: boolean) => {
    summary.push(
      rowXml(
        line++,
        [
          { value: label, style: { font: strong ? 'section' : 'muted' } },
          {
            value,
            style: {
              font: strong ? 'section' : 'muted',
              format: 'money',
              align: 'right',
            },
          },
        ],
        strong ? 26 : 20,
      ),
    );
  };
  figure(report.totalLabel, report.total.toNumber(), true);
  if (report.hidden.gt(0))
    figure('Fora das contas (não soma)', report.hidden.toNumber(), false);
  const block = (title: string, groups: ExportGroup[]) => {
    if (!groups.length) return;
    line++;
    summary.push(
      rowXml(
        line++,
        [
          { value: title, style: { font: 'header', fill: 'ink' } },
          {
            value: 'Total',
            style: { font: 'header', fill: 'ink', align: 'right' },
          },
          {
            value: 'Quanto pesa',
            style: { font: 'header', fill: 'ink', align: 'right' },
          },
        ],
        26,
      ),
    );
    const start = line;
    for (const group of groups)
      summary.push(
        rowXml(
          line++,
          [
            { value: group.label, style: { border: 'line' } },
            {
              value: group.total.toNumber(),
              style: { border: 'line', format: 'money', align: 'right' },
            },
            {
              value: group.share,
              style: { border: 'line', format: 'percent', align: 'right' },
            },
          ],
          22,
        ),
      );
    bars.push(
      `<conditionalFormatting sqref="C${start}:C${line - 1}"><cfRule type="dataBar" priority="${bars.length + 1}"><dataBar minLength="0" maxLength="100"><cfvo type="num" val="0"/><cfvo type="num" val="1"/><color rgb="FFC7CBD1"/></dataBar></cfRule></conditionalFormatting>`,
    );
  };
  block('Categoria', report.byCategory);
  block('Meio de pagamento', report.byAccount);
  block('Mês', report.byMonth);

  const listSheet = sheet({
    rows: list,
    widths: COLUMNS.map(({ width }) => width),
    merges: ['A1:J1', 'A2:J2', `A${last + 1}:E${last + 1}`],
    freeze: 3,
    filter: `A3:J${last}`,
    landscape: true,
  });
  const summarySheet = sheet({
    rows: summary,
    widths: [36, 20, 26],
    merges: ['A1:C1', 'A2:C2'],
    freeze: 2,
    after: bars.join(''),
  });

  const NS = 'http://schemas.openxmlformats.org';
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const SHEETML = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files: Record<string, string> = {
    '[Content_Types].xml': `${HEAD}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${SHEETML}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${SHEETML}.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${SHEETML}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${SHEETML}.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${SHEETML}.sharedStrings+xml"/></Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${HEAD}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets><sheet name="Gastos" sheetId="1" r:id="rId1"/><sheet name="Resumo" sheetId="2" r:id="rId2"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Gastos!$A$3:$J$${last}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">Gastos!$3:$3</definedName></definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels': `${HEAD}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId4" Type="${NS}/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': listSheet,
    'xl/worksheets/sheet2.xml': summarySheet,
    // Por último: as abas acima é que registram os estilos e os textos.
    'xl/styles.xml': styles.xml(),
    'xl/sharedStrings.xml': texts.xml(),
  };
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, xml]) => [name, strToU8(xml)]),
    ),
  );
}
