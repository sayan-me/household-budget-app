// TEST-ONLY helpers for reading the synthetic statements in fixtures/statements.
import fs from 'fs';
import path from 'path';

import { applyMapping, parseStatement } from '../importStatement';

export function fixtureBytes(name: string): Uint8Array {
  return new Uint8Array(fs.readFileSync(path.resolve(__dirname, '../../../fixtures/statements', name)));
}

/** Parses a fixture with its suggested column mapping into normalised rows. */
export async function fixtureRows(name: string, password?: string) {
  const parsed = await parseStatement(name, fixtureBytes(name), password);
  return applyMapping(parsed, parsed.suggestedMapping, 1);
}
