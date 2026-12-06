import { parseNarration, titleCase } from './narration';

// All narrations below are SYNTHETIC, shaped like real HDFC rows
// (fixtures/statements/README.md). Never paste real statement lines here.

describe('parseNarration: UPI', () => {
  it('shop paid by QR: payee name, no note when the app wrote REMARK', () => {
    expect(parseNarration('UPI-GREEN LEAF CAFE-Q123456789@YBL-YESB0YBLUPI-111122223333-REMARK')).toEqual({
      channel: 'upi',
      payee: 'Green Leaf Cafe',
      note: null,
      channelLabel: 'UPI',
    });
  });

  it('keeps the note the payer typed: it is the best Mine/Ours clue', () => {
    const p = parseNarration('UPI-RAMESH KUMAR-RAMESHK99@OKSBI-SBIN0001234-222233334444-VEGGIES AND FRUITS');
    expect(p.payee).toBe('Ramesh Kumar');
    expect(p.note).toBe('Veggies and fruits');
  });

  it('payee name with a trailing space before the dash (name cut by the bank)', () => {
    expect(parseNarration('UPI-SUNRISE SNACKS -Q987654321@YBL-YESB0YBLUPI-333344445555-REMARK').payee).toBe(
      'Sunrise Snacks'
    );
  });

  it('payee name that itself contains a dash', () => {
    const p = parseNarration('UPI-ACME-FOODS PVT LTD-ACME.FOODS@HDFCBANK-HDFC0MERUPI-444455556666-LUNCH');
    expect(p.payee).toBe('Acme-foods PVT LTD');
    expect(p.note).toBe('Lunch');
  });

  it('payee masked to an account number: show the last 4 digits', () => {
    const p = parseNarration('UPI-XXXXXXXX4321-ICIC0000005-555566667777-RENT OCTOBER');
    expect(p.payee).toBe('Bank account ••4321');
    expect(p.note).toBe('Rent october');
  });

  it('masked VPA and app-filled notes are dropped', () => {
    for (const note of ['UPI', 'PAY TO BHARATPE ME', 'VERIFIED PAYTM MER', 'NA']) {
      expect(parseNarration(`UPI-TEA STALL-******1234@YBL-YESB0YBLUPI-666677778888-${note}`).note).toBeNull();
    }
  });

  it('a note that contains a dash survives whole', () => {
    expect(parseNarration('UPI-SHOP-SHOP@PTY-YESB0MCHUPI-777788889999-SODA-WATER').note).toBe('Soda-water');
  });

  it('UPI reversal', () => {
    expect(parseNarration('REV-UPI-12345678901234-SOMEONE@OKHDFCBANK-123456789012-BOOKING').channel).toBe('reversal');
  });
});

describe('parseNarration: other channels', () => {
  it.each([
    ['ACH D- HDFC BANK LTD-123456789', 'auto_debit', 'HDFC Bank LTD'],
    ['SI HGAMP1234567890123456 MSEDCL -05/09/26', 'standing_instruction', 'Msedcl'],
    ['NEFT CR-BARC0INBBIR-EXAMPLE CORP INDIA-A PERSON-123456ONCF99', 'bank_transfer', 'Example Corp India'],
    ['RTGS DR-UTIB0000123-SOME LIFE INSURANCE-NETBANK, MUM-HDFCR1234', 'bank_transfer', 'Some Life Insurance'],
    ['IMPS-612345678901-ASHA DEVI-SBIN-XXXXXXX1234-GIFT', 'bank_transfer', 'Asha Devi'],
    ['IB BILLPAY DR-HDFCMW-123456XXXXXX1234', 'card_bill', 'Credit card bill'],
    ['FUND TRF CC-123456XXXXXX1234', 'card_bill', 'Credit card bill'],
    ['12345678901234- RD INSTALLMENT-SEP 2026', 'deposit', 'RD Installment'],
    ['ATM WDL 1234 PUNE', 'cash', 'Cash withdrawal'],
    ['POS 512345XXXXXX1234 123456789012 03SEP26 12:34:56 PUNE GRAND HOTEL', 'card', 'Pune Grand Hotel'],
    ['FT- A1AINT11 - 1234567890 -  - 12345678901234 - EXAMPLE ADVISORS', 'bank_transfer', 'Example Advisors'],
  ])('%s', (narration, channel, payee) => {
    const p = parseNarration(narration);
    expect(p.channel).toBe(channel);
    expect(p.payee).toBe(payee);
  });

  it('RD installment keeps the month as the note', () => {
    expect(parseNarration('12345678901234- RD INSTALLMENT-SEP 2026').note).toBe('Sep 2026');
  });

  it('card PDF row: city glued to the merchant is stripped', () => {
    expect(parseNarration('ZOMATOGURGAON')).toMatchObject({ channel: 'other', payee: 'Zomato' });
    expect(parseNarration('NETFLIX MUMBAI')).toMatchObject({ payee: 'Netflix' });
  });

  it('never returns an empty payee', () => {
    expect(parseNarration('UPI---').payee).not.toBe('');
    expect(parseNarration('   ').payee).not.toBe('');
  });
});

describe('titleCase', () => {
  it('keeps bank acronyms upper-case', () => {
    expect(titleCase('HDFC BANK LTD')).toBe('HDFC Bank LTD');
    expect(titleCase('jojo  momos')).toBe('Jojo Momos');
  });
});
