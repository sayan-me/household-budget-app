import { getDocumentAsync } from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';

import { pickStatementFile } from './file';

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock('expo-file-system/legacy', () => ({
  readAsStringAsync: jest.fn(),
  deleteAsync: jest.fn(),
  EncodingType: { Base64: 'base64' },
}));

const BASE64 = Buffer.from('Date,Narration\n01/08/26,SALARY').toString('base64');

describe('pickStatementFile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///cache/statement.csv', name: 'statement.csv' }],
    });
    (FileSystem.readAsStringAsync as jest.Mock).mockResolvedValue(BASE64);
  });

  it('reads the statement into memory and deletes the cache copy', async () => {
    const result = await pickStatementFile();
    expect(result?.name).toBe('statement.csv');
    expect(result?.bytes.length).toBeGreaterThan(0);
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith('file:///cache/statement.csv', {
      idempotent: true,
    });
  });

  it('deletes the cache copy even when reading fails', async () => {
    (FileSystem.readAsStringAsync as jest.Mock).mockRejectedValue(new Error('read failed'));
    await expect(pickStatementFile()).rejects.toThrow('read failed');
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith('file:///cache/statement.csv', {
      idempotent: true,
    });
  });

  it('does nothing when the picker is cancelled', async () => {
    (getDocumentAsync as jest.Mock).mockResolvedValue({ canceled: true, assets: [] });
    expect(await pickStatementFile()).toBeNull();
    expect(FileSystem.deleteAsync).not.toHaveBeenCalled();
  });
});
