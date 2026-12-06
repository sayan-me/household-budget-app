// Dev-only helper: extract text lines from a PDF using pdf.js in plain Node.
// Used by Jest tests via child_process so the ESM-only pdf.js build never
// enters Jest's CommonJS module registry.
// Usage: node scripts/extract-pdf-lines.mjs <file.pdf> [password]
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'node:fs';

const [file, password] = process.argv.slice(2);
const data = new Uint8Array(fs.readFileSync(file));
const doc = await getDocument({ data, password }).promise;
const lines = [];

for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
  const page = await doc.getPage(pageNumber);
  const content = await page.getTextContent();
  const rows = new Map();
  for (const item of content.items) {
    if (!('str' in item) || !item.str) continue;
    const x = item.transform[4];
    const y = Math.round(item.transform[5]);
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push({ x, str: item.str });
  }
  for (const y of [...rows.keys()].sort((a, b) => b - a)) {
    const text = rows
      .get(y)
      .sort((a, b) => a.x - b.x)
      .map((i) => i.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (text) lines.push(text);
  }
}

process.stdout.write(JSON.stringify(lines));
