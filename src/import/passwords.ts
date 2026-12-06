import * as SecureStore from 'expo-secure-store';

const PREFIX = 'stmtpw.';

export async function getSavedStatementPassword(bankId: string): Promise<string | null> {
  return SecureStore.getItemAsync(PREFIX + bankId);
}

export async function saveStatementPassword(bankId: string, password: string): Promise<void> {
  await SecureStore.setItemAsync(PREFIX + bankId, password);
}

export async function clearStatementPassword(bankId: string): Promise<void> {
  await SecureStore.deleteItemAsync(PREFIX + bankId);
}

export async function clearAllStatementPasswords(bankIds: string[]): Promise<void> {
  await Promise.all(bankIds.map((id) => clearStatementPassword(id)));
}
