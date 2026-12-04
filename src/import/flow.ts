import { applyMapping } from './importStatement';
import { importRows } from './persist';
import { getSavedMapping, saveAccountMapping } from './mapping';
import type { ColumnMapping, ParsedStatement } from './types';
import type { PendingImport } from '../store/importStore';

export type FlowResult =
  | { kind: 'needsMapping' }
  | { kind: 'imported'; added: number; skipped: number };

export async function continueWithParsed(
  pending: PendingImport,
  parsed: ParsedStatement
): Promise<FlowResult> {
  const saved = getSavedMapping(pending.accountId, parsed.format);
  if (!saved) return { kind: 'needsMapping' };
  return runImport(pending, parsed, saved, false);
}

export async function continueWithMapping(
  pending: PendingImport,
  parsed: ParsedStatement,
  mapping: ColumnMapping
): Promise<FlowResult> {
  return runImport(pending, parsed, mapping, true);
}

async function runImport(
  pending: PendingImport,
  parsed: ParsedStatement,
  mapping: ColumnMapping,
  saveMapping: boolean
): Promise<FlowResult> {
  const rows = applyMapping(parsed, mapping, pending.accountId);
  const result = await importRows(pending.accountId, rows);
  if (saveMapping) {
    saveAccountMapping(pending.accountId, parsed.format, mapping);
  }
  return { kind: 'imported', ...result };
}
