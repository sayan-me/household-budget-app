// Web test build: the browser hands over a File, read straight into memory.
// Nothing is written anywhere (AGENTS.md rule 3).
import * as DocumentPicker from 'expo-document-picker';

import type { PickedStatement } from './file';

export async function pickStatementFile(): Promise<PickedStatement | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['.csv', '.xls', '.xlsx', '.pdf'],
  });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  const bytes = asset.file ? new Uint8Array(await asset.file.arrayBuffer()) : new Uint8Array(await (await fetch(asset.uri)).arrayBuffer());
  return { name: asset.name, bytes };
}
