// Merchant keys: the stable id that merchant memory (merchant_rules) is keyed
// on, so "Sharma Vegetables" tagged Ours · Groceries in August comes back
// pre-filled in September. Pure: no React, no DB.
//
// Rules (AGENTS.md M3, fixtures/statements/README.md, docs/decisions.md):
// - UPI → the VPA, lower-cased (stable across payments; the payee name isn't).
// - A masked VPA ("******1234@ybl", ~45% of UPI rows on a real statement)
//   would collide across payees, so it becomes payee name + VPA domain.
// - UPI to a masked bank account → "acct ••<last 4>" plus the payee name if any.
// - Bank narrations with a known shape (NEFT, IMPS, ACH, SI, POS, FT) → the
//   payee parsed out of them, so reference numbers don't make every row new.
// - Card rows and anything else → description minus refs, digits and a
//   trailing city ("ZOMATOGURGAON" → "zomato").

import { stripRefsAndCity } from './cities';
import { parseNarration, splitUpi } from './narration';

function tidy(text: string): string {
  return text
    .replace(/\d+/g, ' ')
    .replace(/[^a-zA-Z@.*&\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => /[a-zA-Z]/.test(word))
    .join(' ')
    .toLowerCase();
}

export function merchantKey(description: string): string {
  // A UPI reversal keys like the payment it reverses, so it can be matched to it.
  const reversal = description.trim().match(/^REV-(UPI-.*)$/i);
  if (reversal) return merchantKey(reversal[1]);

  const upi = splitUpi(description);
  if (upi) {
    const { payee, handle } = upi;
    const name = tidy(payee);
    if (handle && handle.includes('@')) {
      const [local, domain] = handle.toLowerCase().split('@');
      if (local.includes('*') || /^x{4,}/.test(local)) return `${name || 'upi'}@${domain}`;
      return `${local}@${domain}`;
    }
    if (handle) {
      const last4 = handle.replace(/\D/g, '').slice(-4);
      return `acct ••${last4}${name ? ` ${name}` : ''}`;
    }
    return name || 'upi';
  }

  const parsed = parseNarration(description);
  if (['bank_transfer', 'auto_debit', 'standing_instruction', 'card'].includes(parsed.channel)) {
    const key = tidy(parsed.payee);
    if (key) return `${parsed.channel}:${key}`;
  }

  return tidy(stripRefsAndCity(description)) || tidy(description) || description.trim().toLowerCase();
}
