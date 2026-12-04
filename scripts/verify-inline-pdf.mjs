// Verifies the EXACT inline module inside assets/pdf-reader.html by executing
// it in Node and extracting a statement. This catches broken inlining (missing
// exports, bad worker stub) without needing a device.
// Usage: node scripts/verify-inline-pdf.mjs <file.pdf> [password]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const html = fs.readFileSync(new URL('../assets/pdf-reader.html', import.meta.url), 'utf8');
const moduleMatch = html.match(/<script type="module">([\s\S]*?)<\/script>/);
if (!moduleMatch) throw new Error('No inline module found in pdf-reader.html');

const code = `
globalThis.window = globalThis;
globalThis.ReactNativeWebView = { postMessage() {} };
${moduleMatch[1].replace('GlobalWorkerOptions.workerSrc = window.__pdfWorkerSrc;', '')}

const fs = await import('node:fs');
const bytes = new Uint8Array(fs.readFileSync(process.argv[2]));
const lines = await extractLines(bytes, process.argv[3]);
process.stdout.write(JSON.stringify(lines));
`;

// Write the module beside pdf.worker.mjs so pdf.js's Node fake-worker import
// resolves exactly as it does for the normal Node build. In the WebView, the
// inlined worker loads from a Blob URL instead.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moneydate-inline-pdf-'));
const moduleFile = path.join(dir, 'module.mjs');
fs.writeFileSync(moduleFile, code);
fs.copyFileSync(
  path.resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'),
  path.join(dir, 'pdf.worker.mjs')
);

try {
  await import(pathToFileURL(moduleFile).href);
} catch (error) {
  console.error('VERIFY FAILED:', error?.name, String(error?.message).slice(0, 600));
  process.exit(1);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
