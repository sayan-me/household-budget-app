// Turns a bank "narration" (the Description column) into something a person
// can read on the Review screen: who was paid, the note typed when paying,
// and how the money moved. Pure: no React, no DB.
//
// Shapes come from fixtures/statements/README.md and a real HDFC savings
// statement (read locally, never committed):
//   UPI-<payee>-<vpa>-<IFSC>-<ref>-<note>        payee may itself contain "-"
//   UPI-XXXXXXXX1234-<IFSC>-<ref>-<note>          payee masked to an account no.
//   ACH D- <company>-<ref>                         auto-debit (loan EMI, SIP)
//   SI <code> <company> -dd/mm/yy                  standing instruction (bills)
//   NEFT CR-/NEFT DR-/RTGS DR-<IFSC>-<name>-...    bank transfers
//   IMPS-<ref>-<name>-...
//   POS <card> <ref> <ddMONyy> <hh:mm:ss> <merchant>
//   IB BILLPAY DR-..., FUND TRF CC-...             credit card bill payments
//   <account>- RD INSTALLMENT-SEP 2026             recurring deposit
//   card PDF rows: ZOMATOGURGAON, NETFLIXMUMBAI    merchant glued to city

import { stripRefsAndCity } from './cities';

export type Channel =
  | 'upi'
  | 'card'
  | 'auto_debit'
  | 'standing_instruction'
  | 'bank_transfer'
  | 'card_bill'
  | 'deposit'
  | 'cash'
  | 'reversal'
  | 'other';

export interface ParsedNarration {
  channel: Channel;
  /** Who was paid, title-cased for display. Never empty. */
  payee: string;
  /** The note the payer typed (UPI remark), sentence-cased; null if none. */
  note: string | null;
  /** Short words for how the money moved, e.g. "UPI", "Auto-debit". */
  channelLabel: string;
}

const CHANNEL_LABELS: Record<Channel, string> = {
  upi: 'UPI',
  card: 'Card',
  auto_debit: 'Auto-debit',
  standing_instruction: 'Standing instruction',
  bank_transfer: 'Bank transfer',
  card_bill: 'Card bill',
  deposit: 'Deposit',
  cash: 'Cash',
  reversal: 'Reversal',
  other: 'Bank entry',
};

// Remarks the UPI app fills in when the payer typed nothing.
const DEFAULT_UPI_NOTES = [
  /^remark$/i,
  /^upi$/i,
  /^na$/i,
  /^no remarks?$/i,
  /^pay(ment)? to\b/i,
  /^paid via\b/i,
  /^sent (using|from)\b/i,
  /^verified paytm\b/i,
  /^collect\b/i,
];

// Acronyms that look wrong title-cased.
const KEEP_UPPER = new Set(['HDFC', 'ICICI', 'SBI', 'LIC', 'RD', 'FD', 'SIP', 'EMI', 'ATM', 'UPI', 'NEFT', 'IMPS', 'RTGS', 'LTD', 'PVT']);

export function titleCase(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => {
      const upper = word.toUpperCase();
      if (KEEP_UPPER.has(upper.replace(/[^A-Z]/g, ''))) return upper;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

function sentenceCase(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ').toLowerCase();
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

const isHandle = (seg: string) => seg.includes('@');
const isMaskedAccount = (seg: string) => /^X{4,}\d*$/i.test(seg.trim());
const isIfsc = (seg: string) => /^[A-Z]{4}0[A-Z0-9]{6}$/i.test(seg.trim());

/**
 * The raw payee name and handle (VPA, or masked account number) of a UPI
 * narration, or null when it isn't UPI. The payee name can itself contain "-",
 * so this anchors on the handle rather than splitting at fixed positions.
 */
export function splitUpi(description: string): { payee: string; handle: string | null } | null {
  const m = description.trim().match(/^UPI-(.*)$/i);
  if (!m) return null;
  const segs = m[1].split('-');
  const anchor = segs.findIndex((s) => isHandle(s) || isMaskedAccount(s));
  if (anchor < 0) return { payee: (segs[0] ?? '').trim(), handle: null };
  return { payee: segs.slice(0, anchor).join('-').trim(), handle: segs[anchor].trim() };
}

function parseUpi(rest: string): ParsedNarration {
  const segs = rest.split('-');
  // Anchor on the VPA (has "@") or a masked account number. Everything
  // before it is the payee name, which can itself contain "-".
  let anchor = segs.findIndex((s) => isHandle(s) || isMaskedAccount(s));
  if (anchor < 0) anchor = segs.findIndex(isIfsc) - 1;

  let payee = '';
  let after: string[] = [];
  if (anchor >= 0) {
    payee = segs.slice(0, anchor).join('-').trim();
    if (!payee && isMaskedAccount(segs[anchor])) {
      payee = `Bank account ••${segs[anchor].replace(/\D/g, '').slice(-4)}`;
    }
    // After the anchor: IFSC, reference number, then the note.
    after = segs.slice(anchor + 1);
    if (after.length && isIfsc(after[0])) after = after.slice(1);
    if (after.length && /^\d{6,}$/.test(after[0].trim())) after = after.slice(1);
  } else {
    payee = segs[0] ?? '';
  }

  const rawNote = after.join('-').trim();
  const note = rawNote && !DEFAULT_UPI_NOTES.some((re) => re.test(rawNote)) ? sentenceCase(rawNote) : null;

  return {
    channel: 'upi',
    payee: payee.startsWith('Bank account') ? payee : titleCase(payee) || 'UPI payment',
    note,
    channelLabel: CHANNEL_LABELS.upi,
  };
}

function result(channel: Channel, payee: string, note: string | null = null): ParsedNarration {
  const clean = payee.trim();
  return {
    channel,
    payee: clean ? titleCase(clean) : CHANNEL_LABELS[channel],
    note: note ? sentenceCase(note) : null,
    channelLabel: CHANNEL_LABELS[channel],
  };
}

/** For payees we name ourselves ("Cash withdrawal"): no title-casing. */
function fixed(channel: Channel, payee: string): ParsedNarration {
  return {
    channel,
    payee,
    note: null,
    channelLabel: CHANNEL_LABELS[channel],
  };
}

/** First segment that looks like a name (has letters, isn't an IFSC or a ref). */
function firstName(segs: string[]): string {
  return segs.map((s) => s.trim()).find((s) => /[A-Z]{2}/i.test(s) && !isIfsc(s) && !/\d{5,}/.test(s)) ?? '';
}

export function parseNarration(description: string): ParsedNarration {
  const text = description.trim().replace(/\s+/g, ' ');
  let m: RegExpMatchArray | null;

  if ((m = text.match(/^REV-UPI-(.*)$/i))) {
    return fixed('reversal', 'UPI reversal');
  }
  if ((m = text.match(/^UPI-(.*)$/i))) return parseUpi(m[1]);

  if ((m = text.match(/^ACH [DC]-\s*(.*)$/i))) {
    return result('auto_debit', m[1].replace(/-\s*\S*\d{5,}\S*\s*$/, ''));
  }
  if ((m = text.match(/^SI \S+ (.*?)\s*-\s*\d{2}\/\d{2}\/\d{2,4}\s*$/i))) {
    return result('standing_instruction', m[1]);
  }
  if ((m = text.match(/^(?:NEFT|RTGS) (?:CR|DR)-(.*)$/i))) {
    return result('bank_transfer', firstName(m[1].split('-')));
  }
  if ((m = text.match(/^IMPS-(.*)$/i))) {
    return result('bank_transfer', firstName(m[1].split('-')));
  }
  if (/^(IB BILLPAY|FUND TRF CC|CREDIT CARD PAYMENT)/i.test(text)) {
    return fixed('card_bill', 'Credit card bill');
  }
  if ((m = text.match(/^\d{8,}-\s*(RD|FD) INSTALL?MENT-?\s*(.*)$/i))) {
    return result('deposit', `${m[1]} installment`, m[2] || null);
  }
  if (/^(ATM|NWD|CASH WDL|EAW)\b/i.test(text)) {
    return fixed('cash', 'Cash withdrawal');
  }
  if ((m = text.match(/^POS \S+ (?:\d+ )?(?:\d{2}[A-Z]{3}\d{2} )?(?:\d{2}:\d{2}:\d{2} )?(.*)$/i))) {
    return result('card', stripRefsAndCity(m[1]) || m[1]);
  }
  if ((m = text.match(/^FT-(.*)$/i))) {
    const names = m[1].split(' - ').map((s) => s.trim()).filter((s) => /[A-Z]{3}/i.test(s) && !/^FT-/i.test(s) && !/\d{4,}/.test(s));
    return result('bank_transfer', names[names.length - 1] ?? 'Fund transfer');
  }

  // Card statement rows and anything else: drop refs and a glued city.
  return result('other', stripRefsAndCity(text) || text);
}
