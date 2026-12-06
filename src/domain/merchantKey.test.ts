import { merchantKey } from './merchantKey';

// SYNTHETIC narrations shaped like real HDFC rows (fixtures/statements/README.md).

describe('merchantKey: UPI', () => {
  it('uses the VPA, so every payment to the same shop shares one key whatever the ref and note', () => {
    const a = merchantKey('UPI-SHARMA VEGETABLES-paytmqr2810049@paytm-HDFC0000001-908053162473-UPI');
    const b = merchantKey('UPI-SHARMA VEG-paytmqr2810049@paytm-HDFC0000001-566392613993-TOMATOES');
    expect(a).toBe('paytmqr2810049@paytm');
    expect(b).toBe(a);
  });

  it('payee names containing a dash still find the VPA', () => {
    expect(merchantKey('UPI-ACME-FOODS PVT LTD-ACME.FOODS@HDFCBANK-HDFC0MERUPI-444455556666-LUNCH')).toBe(
      'acme.foods@hdfcbank'
    );
  });

  it('a masked VPA becomes payee name + VPA domain, so two masked payees do not collide', () => {
    const tea = merchantKey('UPI-TEA STALL-******1234@YBL-YESB0YBLUPI-111122223333-REMARK');
    const milk = merchantKey('UPI-MILK BOOTH-******1234@YBL-YESB0YBLUPI-111122224444-REMARK');
    expect(tea).toBe('tea stall@ybl');
    expect(milk).toBe('milk booth@ybl');
  });

  it('UPI to a masked bank account keys on the last 4 digits', () => {
    expect(merchantKey('UPI-XXXXXXXX4321-ICIC0000005-555566667777-RENT OCTOBER')).toBe('acct ••4321');
  });
});

describe('merchantKey: card rows', () => {
  it('strips a glued trailing city', () => {
    expect(merchantKey('ZOMATOGURGAON')).toBe('zomato');
    expect(merchantKey('NETFLIXMUMBAI')).toBe('netflix');
  });

  it('a purchase and its refund share a key (refund matching relies on it)', () => {
    expect(merchantKey('AMAZON WEB SERVICESMUMBAI')).toBe('amazon web services');
  });

  it('drops refs and digits', () => {
    expect(merchantKey('IGST-VPS0000000001-RATE 18.0 -27 (Ref# ST000000000000000000001)')).toBe('igst vps rate');
    expect(merchantKey('EMI ADARSH AUTOMOBILES PR13PUNE')).toBe('emi adarsh automobiles pr');
  });
});

describe('merchantKey: bank narrations', () => {
  it('auto-debits key on the company, not the reference', () => {
    expect(merchantKey('ACH D- HDFC BANK LTD-HOMELOAN0000123')).toBe(merchantKey('ACH D- HDFC BANK LTD-HOMELOAN0000999'));
  });

  it('NEFT transfers key on the payee name', () => {
    const a = merchantKey('NEFT DR-ICIC0000001-ASHA LANDLORD-NETBANK, MUM-N123456789012-RENT');
    const b = merchantKey('NEFT DR-ICIC0000001-ASHA LANDLORD-NETBANK, MUM-N999999999999-RENT');
    expect(a).toBe(b);
    expect(a).toContain('asha landlord');
  });
});

describe('merchantKey: reversals', () => {
  it('a UPI reversal keys like the payment it reverses', () => {
    expect(merchantKey('REV-UPI-SWIGGY-swiggy.payu@hdfcbank-HDFC0000001-277660601409-UPI')).toBe(
      merchantKey('UPI-SWIGGY-swiggy.payu@hdfcbank-HDFC0000001-111111111111-UPI')
    );
  });
});
