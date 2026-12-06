// TEST-ONLY. Kept apart from fixtures.ts so mocking pdfExtract with it
// doesn't import the module being mocked.
/* eslint-disable @typescript-eslint/no-require-imports */
import fs from 'fs';
import path from 'path';

/**
 * pdf.js is ESM-only, so tests run it in plain Node through a helper script.
 * Use as: jest.mock('./pdfExtract', () => require('./testing/nodePdfExtract').nodePdfExtract);
 */
export const nodePdfExtract = {
  extractPdfTextLines: async (data: Uint8Array, password?: string): Promise<string[]> => {
    const { execFileSync } = require('child_process') as typeof import('child_process');
    const os = require('os') as typeof import('os');
    const script = path.resolve(__dirname, '../../../scripts/extract-pdf-lines.mjs');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moneydate-pdf-'));
    const file = path.join(dir, 'statement.pdf');
    fs.writeFileSync(file, data);
    try {
      const args = [script, file];
      if (password) args.push(password);
      return JSON.parse(execFileSync(process.execPath, args, { encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 }));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
};

