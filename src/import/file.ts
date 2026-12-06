import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';

export interface PickedStatement {
  name: string;
  bytes: Uint8Array;
}

export async function pickStatementFile(): Promise<PickedStatement | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: [
      'text/csv',
      'text/comma-separated-values',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/pdf',
    ],
    copyToCacheDirectory: true,
  });

  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];

  try {
    const base64 = await FileSystem.readAsStringAsync(asset.uri, {
      encoding: FileSystem.EncodingType.Base64,
    });

    return {
      name: asset.name,
      bytes: new Uint8Array(decode(base64)),
    };
  } finally {
    // The statement is read into memory; never leave a plaintext copy behind.
    await FileSystem.deleteAsync(asset.uri, { idempotent: true });
  }
}
