import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageBreak,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  VerticalMergeType,
  WidthType,
  type FileChild,
  type IBorderOptions,
} from 'docx';

const TH_FONT = 'TH Sarabun New';
// A4 in twips: 210mm = 11906 twips, 297mm = 16838 twips
const A4_SHORT = 11906;
const A4_LONG = 16838;

interface MiniNode {
  type: 'tag' | 'text';
  tag?: string;
  attrs?: Record<string, string>;
  text?: string;
  children?: MiniNode[];
}

function decodeEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const k = m[1].toLowerCase();
    attrs[k] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

/** Lightweight, zero-dependency HTML DOM tree parser resilient to real report HTML */
function parseHtmlToTree(html: string): MiniNode {
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '');

  const bodyMatch = cleaned.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const src = bodyMatch ? bodyMatch[1] : cleaned;

  const root: MiniNode = { type: 'tag', tag: 'root', attrs: {}, children: [] };
  const stack: MiniNode[] = [root];
  const tokenRe = /<(\/?)([a-zA-Z0-9]+)([^>]*?)(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;

  while ((m = tokenRe.exec(src))) {
    const [, closing, tagRaw, attrRaw, selfClose, textRaw] = m;
    if (textRaw !== undefined) {
      const txt = decodeEntities(textRaw);
      if (txt.trim().length > 0) {
        stack[stack.length - 1].children!.push({ type: 'text', text: txt.replace(/\s+/g, ' ') });
      }
      continue;
    }
    const tag = tagRaw.toLowerCase();
    if (closing) {
      for (let i = stack.length - 1; i >= 1; i -= 1) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const node: MiniNode = {
      type: 'tag',
      tag,
      attrs: parseAttrs(attrRaw || ''),
      children: [],
    };
    stack[stack.length - 1].children!.push(node);
    if (!selfClose && !VOID_TAGS.has(tag)) {
      stack.push(node);
    }
  }
  return root;
}

function getText(node: MiniNode): string {
  if (node.type === 'text') return node.text || '';
  if (node.tag === 'br') return '\n';
  return (node.children || []).map(getText).join('').replace(/[ \t]+/g, ' ');
}

function hasClass(node: MiniNode, cls: string): boolean {
  const c = (node.attrs?.class || '').split(/\s+/);
  return c.includes(cls);
}

function hasAnyClass(node: MiniNode, list: string[]): boolean {
  const c = new Set((node.attrs?.class || '').split(/\s+/));
  return list.some((x) => c.has(x));
}

function parseStyleProp(node: MiniNode, prop: string): string {
  const style = node.attrs?.style || '';
  const m = style.match(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'i'));
  return m ? m[1].trim() : '';
}

function toHexColor(raw?: string): string | undefined {
  if (!raw) return undefined;
  const s = raw.trim().toLowerCase();
  const hex6 = s.match(/#([0-9a-f]{6})\b/);
  if (hex6) return hex6[1].toUpperCase();
  const hex3 = s.match(/#([0-9a-f]{3})\b/);
  if (hex3) {
    return hex3[1]
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase();
  }
  return undefined;
}

function resolveAlignment(node: MiniNode, defaultAlign: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT) {
  const ta = parseStyleProp(node, 'text-align').toLowerCase();
  const cls = (node.attrs?.class || '').toLowerCase();
  const alignAttr = (node.attrs?.align || '').toLowerCase();
  const v = ta || alignAttr;
  if (v === 'center' || cls.includes('center') || cls.includes('hdr') || cls.includes('doc-header') || cls.includes('doc-title') || cls.includes('doc-school') || cls.includes('sig-box')) {
    return AlignmentType.CENTER;
  }
  if (v === 'right' || cls.includes('right') || cls.includes('num') || cls.includes('amt')) {
    return AlignmentType.RIGHT;
  }
  if (v === 'justify') return AlignmentType.JUSTIFIED;
  return defaultAlign;
}

/**
 * Official Thai Government / OBEC Sarabun sizing hierarchy:
 * - Main titles (h1 / .doc-title / .hdr-line1 / .hdr-title): 20pt bold (size 40)
 * - Section headings (h2 / h3 / .doc-school / .hdr-line2 / .sec-title): 18pt bold (size 36)
 * - Body text & standard paragraphs: 16pt (size 32)
 * - Dense data table cells (>12 cols like 31-day savings ledger): 12–14pt so columns never break awkwardly on A4
 */
function resolveHeadingSize(node: MiniNode): { sizeHalfPt: number; bold: boolean } {
  const tag = node.tag || '';
  if (tag === 'h1' || hasAnyClass(node, ['doc-title', 'hdr-line1', 'hdr-title', 'cover-title'])) {
    return { sizeHalfPt: 40, bold: true }; // 20pt Bold
  }
  if (tag === 'h2' || tag === 'h3' || hasAnyClass(node, ['doc-school', 'hdr-line2', 'hdr-sub', 'sec-title', 'section-title', 'sub-title'])) {
    return { sizeHalfPt: 36, bold: true }; // 18pt Bold
  }
  const fw = parseStyleProp(node, 'font-weight');
  const bold = tag === 'strong' || tag === 'b' || fw === 'bold' || Number(fw) >= 600 || hasAnyClass(node, ['bold', 'font-bold', 'subj-name']);
  const fs = parseStyleProp(node, 'font-size');
  const ptMatch = fs.match(/(\d+(?:\.\d+)?)pt/i);
  if (ptMatch) {
    const pt = Number(ptMatch[1]);
    if (pt >= 19) return { sizeHalfPt: 40, bold: true };
    if (pt >= 17.5) return { sizeHalfPt: 36, bold: true };
    if (pt >= 14) return { sizeHalfPt: 32, bold };
  }
  return { sizeHalfPt: 32, bold }; // 16pt standard TH Sarabun New
}

function collectRuns(node: MiniNode, baseSize: number, baseBold: boolean, baseColor?: string): TextRun[] {
  const runs: TextRun[] = [];
  const walk = (n: MiniNode, size: number, bold: boolean, italics: boolean, color?: string) => {
    if (n.type === 'text') {
      const txt = n.text || '';
      if (!txt) return;
      runs.push(
        new TextRun({
          text: txt,
          font: { name: TH_FONT, ascii: TH_FONT, hAnsi: TH_FONT, cs: TH_FONT, eastAsia: TH_FONT },
          size,
          bold,
          italics,
          color: color || '111827',
        })
      );
      return;
    }
    if (n.tag === 'br') {
      runs.push(new TextRun({ break: 1 }));
      return;
    }
    const nextBold = bold || n.tag === 'b' || n.tag === 'strong' || n.tag === 'th' || Number(parseStyleProp(n, 'font-weight')) >= 600 || hasClass(n, 'subj-name');
    const nextItal = italics || n.tag === 'i' || n.tag === 'em';
    const nextColor = toHexColor(parseStyleProp(n, 'color')) || color;
    for (const ch of n.children || []) {
      walk(ch, size, nextBold, nextItal, nextColor);
    }
  };
  walk(node, baseSize, baseBold, false, baseColor);
  return runs;
}

function makeBorder(show: boolean, color = '334155'): IBorderOptions {
  return show
    ? { style: BorderStyle.SINGLE, size: 4, color }
    : { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
}

function convertTable(tableNode: MiniNode, isLandscape: boolean): Table | null {
  const trNodes: MiniNode[] = [];
  const collectTrs = (n: MiniNode) => {
    if (n.type !== 'tag') return;
    if (n.tag === 'tr') {
      trNodes.push(n);
      return;
    }
    for (const ch of n.children || []) collectTrs(ch);
  };
  collectTrs(tableNode);
  if (trNodes.length === 0) return null;

  const isBorderless = hasAnyClass(tableNode, ['sig-table', 'no-border', 'meta-table', 'hdr-table', 'sign-table']);
  const maxCols = Math.max(
    1,
    ...trNodes.map((tr) =>
      (tr.children || [])
        .filter((c) => c.tag === 'td' || c.tag === 'th')
        .reduce((acc, c) => acc + Math.max(1, Number(c.attrs?.colspan || 1)), 0)
    )
  );

  // Adaptive TH Sarabun font size inside dense wide tables (e.g. 31-day savings grid)
  const cellFontHalfPt =
    maxCols >= 24 ? 22 : maxCols >= 14 ? 24 : maxCols >= 9 ? 28 : 30; // 11pt / 12pt / 14pt / 15pt (or 16pt for signature tables)
  const actualCellHalfPt = isBorderless ? 32 : cellFontHalfPt;

  // Track active rowspans per visual column index so OOXML grid stays 100% valid for Office 365!
  const activeRowSpans: Array<{ remaining: number; colSpan: number; isHeader: boolean; bg?: string }> = [];

  const docxRows: TableRow[] = [];

  for (const tr of trNodes) {
    const rawCells = (tr.children || []).filter((c) => c.tag === 'td' || c.tag === 'th');
    const rowCells: TableCell[] = [];
    let colIdx = 0;

    const flushContinuedSpans = () => {
      while (activeRowSpans[colIdx] && activeRowSpans[colIdx].remaining > 0) {
        const sp = activeRowSpans[colIdx];
        rowCells.push(
          new TableCell({
            columnSpan: sp.colSpan,
            verticalMerge: VerticalMergeType.CONTINUE,
            verticalAlign: VerticalAlign.CENTER,
            shading: sp.bg ? { type: ShadingType.CLEAR, fill: sp.bg, color: 'auto' } : undefined,
            borders: {
              top: makeBorder(!isBorderless),
              bottom: makeBorder(!isBorderless),
              left: makeBorder(!isBorderless),
              right: makeBorder(!isBorderless),
            },
            children: [new Paragraph({ children: [] })],
          })
        );
        sp.remaining -= 1;
        colIdx += sp.colSpan;
      }
    };

    for (const cell of rawCells) {
      flushContinuedSpans();
      const colSpan = Math.max(1, Number(cell.attrs?.colspan || 1));
      const rowSpan = Math.max(1, Number(cell.attrs?.rowspan || 1));
      const isTh = cell.tag === 'th';
      const bgHex =
        toHexColor(parseStyleProp(cell, 'background-color') || parseStyleProp(cell, 'background')) ||
        (isTh && !isBorderless ? 'F1F5F9' : undefined);

      if (rowSpan > 1) {
        activeRowSpans[colIdx] = { remaining: rowSpan - 1, colSpan, isHeader: isTh, bg: bgHex };
      }

      const align = resolveAlignment(cell, isTh || isBorderless ? AlignmentType.CENTER : AlignmentType.LEFT);
      const cellParagraphs: Paragraph[] = [];

      // Split block children (div/p) into tidy separate lines inside the cell
      const blockChildren = (cell.children || []).filter(
        (ch) => ch.type === 'tag' && (ch.tag === 'div' || ch.tag === 'p')
      );
      if (blockChildren.length > 0) {
        for (const bc of blockChildren) {
          const runs = collectRuns(bc, actualCellHalfPt, isTh);
          if (runs.length > 0) {
            cellParagraphs.push(
              new Paragraph({
                alignment: resolveAlignment(bc, align),
                spacing: { before: 15, after: 15, line: 220 },
                children: runs,
              })
            );
          }
        }
      }
      if (cellParagraphs.length === 0) {
        const runs = collectRuns(cell, actualCellHalfPt, isTh);
        cellParagraphs.push(
          new Paragraph({
            alignment: align,
            spacing: { before: 20, after: 20, line: 220 },
            children:
              runs.length > 0
                ? runs
                : [
                    new TextRun({
                      text: getText(cell).trim() || '',
                      font: { name: TH_FONT, ascii: TH_FONT, hAnsi: TH_FONT, cs: TH_FONT, eastAsia: TH_FONT },
                      size: actualCellHalfPt,
                      bold: isTh,
                    }),
                  ],
          })
        );
      }

      rowCells.push(
        new TableCell({
          columnSpan: colSpan > 1 ? colSpan : undefined,
          verticalMerge: rowSpan > 1 ? VerticalMergeType.RESTART : undefined,
          verticalAlign: VerticalAlign.CENTER,
          margins: {
            top: maxCols >= 20 ? 30 : 60,
            bottom: maxCols >= 20 ? 30 : 60,
            left: maxCols >= 20 ? 25 : 80,
            right: maxCols >= 20 ? 25 : 80,
          },
          shading: bgHex ? { type: ShadingType.CLEAR, fill: bgHex, color: 'auto' } : undefined,
          borders: {
            top: makeBorder(!isBorderless),
            bottom: makeBorder(!isBorderless),
            left: makeBorder(!isBorderless),
            right: makeBorder(!isBorderless),
          },
          children: cellParagraphs,
        })
      );
      colIdx += colSpan;
    }
    flushContinuedSpans();

    if (rowCells.length > 0) {
      docxRows.push(new TableRow({ children: rowCells }));
    }
  }

  if (docxRows.length === 0) return null;

  const usableTwips = (isLandscape ? A4_LONG : A4_SHORT) - 1440; // minus 0.5in margins each side
  return new Table({
    width: { size: usableTwips, type: WidthType.DXA },
    rows: docxRows,
  });
}

function collectPageElements(root: MiniNode): MiniNode[] {
  const pages: MiniNode[] = [];
  const walk = (n: MiniNode) => {
    if (n.type !== 'tag') return;
    if (hasClass(n, 'a4-page')) {
      pages.push(n);
      return;
    }
    for (const ch of n.children || []) walk(ch);
  };
  walk(root);
  return pages.length > 0 ? pages : [root];
}

function convertBlocks(node: MiniNode, isLandscape: boolean, out: FileChild[]): void {
  for (const ch of node.children || []) {
    if (ch.type === 'text') {
      const t = (ch.text || '').trim();
      if (t) {
        out.push(
          new Paragraph({
            spacing: { before: 40, after: 40, line: 240 },
            children: [
              new TextRun({
                text: t,
                font: { name: TH_FONT, ascii: TH_FONT, hAnsi: TH_FONT, cs: TH_FONT, eastAsia: TH_FONT },
                size: 32,
              }),
            ],
          })
        );
      }
      continue;
    }
    const tag = ch.tag || '';
    if (tag === 'table') {
      const tbl = convertTable(ch, isLandscape);
      if (tbl) {
        out.push(tbl);
        out.push(new Paragraph({ spacing: { before: 40, after: 40 }, children: [] }));
      }
      continue;
    }
    if (tag === 'hr') {
      out.push(
        new Paragraph({
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' } },
          spacing: { before: 80, after: 80 },
          children: [],
        })
      );
      continue;
    }
    // Check if container holds child tables or child block divisions
    const hasNestedStruct = (ch.children || []).some(
      (gc) =>
        gc.type === 'tag' &&
        ['table', 'div', 'section', 'article', 'header', 'footer', 'ul', 'ol', 'h1', 'h2', 'h3', 'p'].includes(
          gc.tag || ''
        )
    );
    if (hasNestedStruct && !['h1', 'h2', 'h3', 'p', 'li'].includes(tag)) {
      convertBlocks(ch, isLandscape, out);
      continue;
    }

    const txt = getText(ch).trim();
    if (!txt) continue;

    const { sizeHalfPt, bold } = resolveHeadingSize(ch);
    const align = resolveAlignment(ch, AlignmentType.LEFT);
    const runs = collectRuns(ch, sizeHalfPt, bold);
    if (runs.length > 0) {
      const bulletPrefix = tag === 'li' ? [new TextRun({ text: '• ', font: { name: TH_FONT, ascii: TH_FONT, hAnsi: TH_FONT, cs: TH_FONT, eastAsia: TH_FONT }, size: sizeHalfPt, bold: true })] : [];
      out.push(
        new Paragraph({
          alignment: align,
          spacing: {
            before: sizeHalfPt >= 36 ? 80 : 35,
            after: sizeHalfPt >= 36 ? 60 : 35,
            line: 240,
          },
          children: [...bulletPrefix, ...runs],
        })
      );
    }
  }
}

export interface HtmlToDocxOptions {
  title?: string;
  orientation?: 'portrait' | 'landscape' | 'auto';
}

/**
 * Converts ANY KRUPOCK.COM A4 HTML report into a 100% genuine Microsoft Word Office 365
 * & Google Docs compatible OOXML `.docx` Buffer using official TH Sarabun New typography
 * (16pt body, 18pt subheading bold, 20pt heading bold).
 */
export async function convertReportHtmlToDocxBuffer(
  html: string,
  options: HtmlToDocxOptions = {}
): Promise<Buffer> {
  const lower = html.toLowerCase();
  const autoLandscape =
    options.orientation === 'landscape' ||
    (options.orientation !== 'portrait' &&
      (lower.includes('size: a4 landscape') ||
        lower.includes('data-orientation="landscape"') ||
        lower.includes('mso-page-orientation: landscape') ||
        lower.includes('297mm')));

  const tree = parseHtmlToTree(html);
  const pages = collectPageElements(tree);

  const sections = pages.map((pageNode, idx) => {
    const pageOriAttr = (pageNode.attrs?.['data-orientation'] || '').toLowerCase();
    const isLandscape =
      pageOriAttr === 'landscape'
        ? true
        : pageOriAttr === 'portrait'
        ? false
        : autoLandscape;

    const children: FileChild[] = [];
    convertBlocks(pageNode, isLandscape, children);
    if (children.length === 0) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: options.title || `หน้า ${idx + 1}`,
              font: { name: TH_FONT, ascii: TH_FONT, hAnsi: TH_FONT, cs: TH_FONT, eastAsia: TH_FONT },
              size: 32,
            }),
          ],
        })
      );
    }

    return {
      properties: {
        page: {
          size: {
            orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            width: isLandscape ? A4_LONG : A4_SHORT,
            height: isLandscape ? A4_SHORT : A4_LONG,
          },
          margin: {
            top: 680,    // ~12mm
            bottom: 680, // ~12mm
            left: 720,   // ~12.7mm
            right: 720,  // ~12.7mm
          },
        },
      },
      children,
    };
  });

  const doc = new Document({
    creator: 'KRUPOCK.COM — โรงเรียนบ้านหาดเค็ด (สพฐ.)',
    title: options.title || 'เอกสารรายงาน KRUPOCK.COM',
    styles: {
      default: {
        document: {
          run: {
            font: {
              name: TH_FONT,
              ascii: TH_FONT,
              hAnsi: TH_FONT,
              cs: TH_FONT,
              eastAsia: TH_FONT,
            },
            size: 32, // 16pt TH Sarabun New
            color: '111827',
          },
        },
      },
    },
    sections,
  });

  // Prevent unused import lint
  void PageBreak;
  return Packer.toBuffer(doc);
}
