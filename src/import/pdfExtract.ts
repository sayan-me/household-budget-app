// Default (Node) PDF text extraction using pdf.js. On native platforms Metro
// resolves pdfExtract.native.ts instead, which uses the hidden WebView bridge.

export type PdfExtractorHandler = (data: Uint8Array, password?: string) => Promise<string[]>;

let handler: PdfExtractorHandler | null = null;

export function registerPdfExtractor(next: PdfExtractorHandler | null): void {
  handler = next;
}

export async function extractPdfTextLines(
  data: Uint8Array,
  password?: string
): Promise<string[]> {
  if (handler) return handler(data, password);

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data, password }).promise;
  const lines: string[] = [];

  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    const rows = new Map<number, { x: number; str: string }[]>();

    for (const item of content.items) {
      if (!('str' in item) || !item.str) continue;
      const x = item.transform[4];
      const y = Math.round(item.transform[5]);
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y)?.push({ x, str: item.str });
    }

    const sortedY = [...rows.keys()].sort((a, b) => b - a);
    for (const y of sortedY) {
      const items = rows.get(y) ?? [];
      items.sort((a, b) => a.x - b.x);
      const text = items
        .map((i) => i.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (text) lines.push(text);
    }
  }

  return lines;
}
