// Merchant keys: stable identifiers used for merchant memory.
// UPI → the VPA; card → description minus trailing city; refs/digits stripped.

const CITIES = [
  'SAN FRANCISCO',
  'SAN FRANCISC',
  'BENGALURU',
  'BANGALORE',
  'GURGAON',
  'GURUGRAM',
  'MUMBAI',
  'DELHI',
  'NOIDA',
  'PUNE',
  'CHENNAI',
  'HYDERABAD',
  'KOLKATA',
  'AHMEDABAD',
  'JAIPUR',
  'KOCHI',
];

// Card-style description cleanup shared with narration.ts: drops Ref#
// numbers, long digit runs and a trailing known city (glued or separated).
export function stripRefsAndCity(description: string): string {
  let text = description.trim();

  // Drop reference numbers and long digit runs.
  text = text.replace(/\(Ref#[^)]*\)/gi, '').replace(/Ref#?\s*\S+/gi, '');
  text = text.replace(/\b\d{6,}\b/g, '');

  // Strip a trailing known city, glued or separated.
  for (const city of CITIES) {
    const pattern = new RegExp(`${city}\\s*$`, 'i');
    if (pattern.test(text) && text.replace(pattern, '').trim().length > 0) {
      text = text.replace(pattern, '');
      break;
    }
  }
  return text.trim();
}

export function merchantKey(description: string): string {
  const upi = description.match(/^UPI-([^-]+)-([^-]+)-/i);
  if (upi) {
    return upi[2].trim().toLowerCase();
  }

  return stripRefsAndCity(description)
    .replace(/[^a-zA-Z0-9@.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function merchantDisplayName(description: string): string {
  const upi = description.match(/^UPI-([^-]+)-([^-]+)-/i);
  if (upi) return upi[1].trim();
  return description;
}
