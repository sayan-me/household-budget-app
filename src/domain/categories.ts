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
