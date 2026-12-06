const BANK_HINTS: Record<string, string> = {
  hdfc: 'For HDFC cards it is usually the first four letters of your name plus your date and month of birth (DDMM). For HDFC accounts, check the email the statement came with.',
  icici: 'For ICICI credit cards it is usually part of your name plus your date of birth. The email your statement came with says the exact format.',
  sbi: 'For SBI cards and accounts, check the email or app your statement came from for the password format.',
  axis: 'For Axis Bank statements, the password is usually a combination of your name and date of birth. Check the statement email.',
  kotak: 'For Kotak statements, check the email or app your statement came from for the password format.',
};

export function bankPasswordHint(bankId: string): string {
  return (
    BANK_HINTS[bankId.toLowerCase()] ??
    'The email or app your statement came from usually says the password format.'
  );
}
