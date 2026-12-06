// Checks a category name typed on the Review screen before it's saved.
// Pure: the caller does the insert.

export const MAX_CATEGORY_LENGTH = 30;

export type NewCategoryCheck =
  | { ok: true; name: string; existingId: number | null }
  | { ok: false; error: string };

export function checkNewCategory(
  input: string,
  existing: { id: number; name: string }[]
): NewCategoryCheck {
  const name = input.trim().replace(/\s+/g, ' ');
  if (!name) return { ok: false, error: 'Type a name first.' };
  if (name.length > MAX_CATEGORY_LENGTH) {
    return { ok: false, error: `Keep it to ${MAX_CATEGORY_LENGTH} characters or fewer.` };
  }
  // "groceries" when "Groceries" exists: reuse it instead of making a twin.
  const match = existing.find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (match) return { ok: true, name: match.name, existingId: match.id };
  return { ok: true, name: name.charAt(0).toUpperCase() + name.slice(1), existingId: null };
}

/** Labels follow the same rules as categories: tidy, reuse case-insensitive matches, 30 chars max. */
export const checkNewLabel = checkNewCategory;

/** The fallback for spends with no category. It can't be renamed or deleted. */
export const FALLBACK_CATEGORY = 'Other';

export type RenameCheck = { ok: true; name: string } | { ok: false; error: string };

/**
 * Checks a rename typed into the edit panel. Same rules as a new name, except
 * the item may keep its own name (e.g. fixing only the letter case), and may
 * not take a name another item already has.
 */
export function checkRename(
  input: string,
  existing: { id: number; name: string }[],
  selfId: number
): RenameCheck {
  const check = checkNewCategory(
    input,
    existing.filter((c) => c.id !== selfId)
  );
  if (!check.ok) return check;
  if (check.existingId !== null) return { ok: false, error: `“${check.name}” already exists.` };
  return { ok: true, name: check.name };
}
