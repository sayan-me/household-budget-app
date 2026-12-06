// Generates assets/pdf-reader.html with pdf.js and its worker INLINED.
// The Android/iOS export only reliably bundles the .html asset, so the reader
// must be a single self-contained file: pdf.js as an inline ES module, and the
// worker as a classic script loaded from a Blob URL.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const pdfJs = fs.readFileSync(
  path.join(root, 'node_modules/pdfjs-dist/legacy/build/pdf.min.mjs'),
  'utf8'
);
const workerJs = fs
  .readFileSync(path.join(root, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'), 'utf8')
  // Classic workers can't contain ESM export statements.
  .replace(/export\s*\{[^}]*\};?/g, '');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Money Date PDF reader</title>
</head>
<body>
<script>
// pdf.js worker, inlined and loaded from a Blob URL (no external files needed).
window.__pdfWorkerSrc = URL.createObjectURL(
  new Blob([${JSON.stringify(workerJs)}], { type: 'application/javascript' })
);
</script>
<script type="module">
${pdfJs}

GlobalWorkerOptions.workerSrc = window.__pdfWorkerSrc;

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function extractLines(data, password) {
  const doc = await getDocument({
    data,
    password: password || undefined,
    isEvalSupported: false,
  }).promise;
  const lines = [];
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    const rows = new Map();
    for (const item of content.items) {
      if (!item.str) continue;
      const x = item.transform[4];
      const y = Math.round(item.transform[5]);
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push({ x, str: item.str });
    }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) {
      const text = rows.get(y)
        .sort((a, b) => a.x - b.x)
        .map((i) => i.str)
        .join(' ')
        .replace(/\\s+/g, ' ')
        .trim();
      if (text) lines.push(text);
    }
  }
  return lines;
}

window.extractPdf = async function (id, base64, password) {
  try {
    const lines = await extractLines(base64ToBytes(base64), password);
    window.ReactNativeWebView.postMessage(JSON.stringify({ id, lines }));
  } catch (error) {
    window.ReactNativeWebView.postMessage(
      JSON.stringify({
        id,
        error: String((error && error.message) || error),
        name: (error && error.name) || 'Error',
      })
    );
  }
};

window.ReactNativeWebView.postMessage(JSON.stringify({ ready: true }));
</script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, 'assets/pdf-reader.html'), html);
console.log('Wrote assets/pdf-reader.html (self-contained, pdf.js inlined)');
