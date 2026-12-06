// Web test build only: no keychain in a browser, so localStorage. Never
// used on a phone.
export const getSecret = async (key: string) => globalThis.localStorage?.getItem(key) ?? null;
export const setSecret = async (key: string, value: string) => globalThis.localStorage?.setItem(key, value);
export const deleteSecret = async (key: string) => globalThis.localStorage?.removeItem(key);
