import { DecryptError, generateHouseholdKey, open, seal } from './crypto';
import { householdCode, NOT_A_CODE, parseHouseholdCode } from './code';

describe('seal / open (tweetnacl secretbox)', () => {
  it('round-trips, including ₹ and non-Latin text', () => {
    const key = generateHouseholdKey();
    const value = { payee: 'Sharma Vegetables', note: 'सब्ज़ी ₹ 🥦', amountPaise: 14_75 };
    expect(open(seal(value, key), key)).toEqual(value);
  });

  it('the ciphertext gives nothing away', () => {
    const sealed = seal({ payee: 'Sharma Vegetables' }, generateHouseholdKey());
    expect(JSON.stringify(sealed)).not.toContain('Sharma');
  });

  it('a different key cannot open it', () => {
    const sealed = seal({ a: 1 }, generateHouseholdKey());
    expect(() => open(sealed, generateHouseholdKey())).toThrow(DecryptError);
  });

  it('a fresh nonce every time: the same value never seals the same way', () => {
    const key = generateHouseholdKey();
    expect(seal({ a: 1 }, key).ciphertext).not.toBe(seal({ a: 1 }, key).ciphertext);
  });
});

describe('household code (screens.md §1 QR payload)', () => {
  const id = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';

  it('is moneydate:v1:<household_id>:<base64url key> and parses back', () => {
    const key = generateHouseholdKey();
    const code = householdCode(id, key);
    expect(code).toMatch(/^moneydate:v1:6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b:[A-Za-z0-9_-]{43}$/);
    const parsed = parseHouseholdCode(code)!;
    expect(parsed.householdId).toBe(id);
    expect([...parsed.key]).toEqual([...key]);
  });

  it('rejects anything that is not a Money Date code', () => {
    expect(parseHouseholdCode('https://example.com')).toBeNull();
    expect(parseHouseholdCode(`moneydate:v1:not-a-uuid:${'A'.repeat(43)}`)).toBeNull();
    expect(parseHouseholdCode(`moneydate:v1:${id}:short`)).toBeNull();
    expect(NOT_A_CODE).toBe("That isn't a Money Date code.");
  });
});
