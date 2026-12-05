import { checkNewCategory } from './categories';

const existing = [
  { id: 1, name: 'Groceries' },
  { id: 2, name: 'Daily spends' },
];

describe('checkNewCategory', () => {
  it('accepts a new name, tidies spaces and capitalises the first letter', () => {
    expect(checkNewCategory('  kids   school ', existing)).toEqual({ ok: true, name: 'Kids school', existingId: null });
  });

  it('reuses an existing category whatever the case', () => {
    expect(checkNewCategory('groceries', existing)).toEqual({ ok: true, name: 'Groceries', existingId: 1 });
  });

  it('rejects empty and over-long names', () => {
    expect(checkNewCategory('   ', existing)).toEqual({ ok: false, error: 'Type a name first.' });
    expect(checkNewCategory('x'.repeat(31), existing)).toEqual({
      ok: false,
      error: 'Keep it to 30 characters or fewer.',
    });
  });
});
