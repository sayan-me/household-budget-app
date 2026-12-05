// Regression tests for the column-mapping screen: it must say which column is
// missing (owner request, 5 Dec 2026) and never import without a Description,
// because Review needs the payee to decide Mine or Ours.

import { fireEvent, render } from '@testing-library/react-native';

import MapScreen from '../app/import/[accountId]/map';
import { useImportStore } from '../src/store/importStore';
import type { ColumnMapping } from '../src/import/types';

jest.mock('expo-router', () => ({
  router: { dismissTo: jest.fn() },
  useRouter: () => ({ back: jest.fn() }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../src/import/flow', () => ({ continueWithMapping: jest.fn() }));

// SYNTHETIC rows in the HDFC savings layout.
const HEADERS = ['Date', 'Narration', 'Chq./Ref.No.', 'Withdrawal Amt.', 'Deposit Amt.'];
const ROWS = [
  ['01/09/26', 'UPI-GREEN LEAF CAFE-Q123456789@YBL-YESB0YBLUPI-111122223333-REMARK', '0000111122223333', 90, null],
  ['02/09/26', 'ACH D- SOME BANK LTD-123456789', '0000002146135248', 2000, null],
  ['03/09/26', 'NEFT CR-BARC0INBBIR-EXAMPLE CORP-A PERSON-123456', '0000000000000000', null, 50000],
];

function openWith(suggestedMapping: ColumnMapping) {
  useImportStore.getState().setPending({
    accountId: 1,
    accountName: 'HDFC savings',
    accountType: 'bank',
    bankId: 'hdfc',
    fileName: 'statement.xls',
    bytes: new Uint8Array(),
    unlockError: false,
    parsed: { format: 'xls', table: { headers: HEADERS, rows: ROWS }, suggestedMapping },
  });
  return render(<MapScreen />);
}

const importButton = (view: Awaited<ReturnType<typeof render>>) => view.getByRole('button', { name: 'Import 3 rows' });

describe('Match the columns', () => {
  it('a good mapping says it looks right and allows import', async () => {
    const view = await openWith(['date', 'description', 'skip', 'debit', 'credit']);
    expect(view.getByText('✓ Looks right: 2 spends and 1 credits in the preview.')).toBeTruthy();
    expect(importButton(view).props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('names the missing Description column and blocks the import', async () => {
    const view = await openWith(['date', 'skip', 'skip', 'debit', 'credit']);
    expect(view.getByText(/^Pick the Description column \(often called Narration or Details\)/)).toBeTruthy();
    expect(importButton(view).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('names the missing Date column and blocks the import', async () => {
    const view = await openWith(['skip', 'description', 'skip', 'debit', 'credit']);
    expect(view.getByText('Pick the Date column. Each spend needs its date.')).toBeTruthy();
    expect(importButton(view).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('fixing the column clears the message', async () => {
    const view = await openWith(['date', 'skip', 'skip', 'debit', 'credit']);
    const narration = view.getByRole('button', { name: /Column Narration, currently Skip/ });
    await fireEvent.press(narration); // Skip → Date
    await fireEvent.press(view.getByRole('button', { name: /Column Narration, currently Date/ })); // → Description
    expect(view.queryByText(/^Pick the Description column/)).toBeNull();
    expect(importButton(view).props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('warns (without blocking) when Description points at the reference-number column', async () => {
    const view = await openWith(['date', 'skip', 'description', 'debit', 'credit']);
    expect(view.getByText(/The Description column looks like numbers, not names/)).toBeTruthy();
  });
});
