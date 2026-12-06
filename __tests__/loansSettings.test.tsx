// M3 Loans section + EMI account flag (screens.md §9).

import { fireEvent, render } from '@testing-library/react-native';

import NewLoanScreen from '../app/settings/loans/new';
import AccountsScreen from '../app/settings/accounts';

jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    router: { back: jest.fn(), push: jest.fn() },
    useRouter: () => ({ back: jest.fn() }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../src/db/loans', () => ({ addLoan: jest.fn(), listLoans: jest.fn(() => []) }));
jest.mock('../src/import/persist', () => ({ reclassifyUnreviewed: jest.fn(() => 2) }));

const account = { id: 1, owner: 'me', name: 'HDFC savings', bankId: 'hdfc', type: 'bank', isEmiAccount: false, columnMappingJson: '{}' };
jest.mock('../src/db', () => {
  const chain = {
    select: () => chain,
    from: () => chain,
    all: () => [account],
    update: () => chain,
    set: () => chain,
    where: () => chain,
    run: () => undefined,
  };
  return { getDb: () => chain };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const loans = require('../src/db/loans') as Record<string, jest.Mock>;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const persist = require('../src/import/persist') as Record<string, jest.Mock>;

beforeEach(() => jest.clearAllMocks());

describe('Add loan', () => {
  it('saves name, EMI in paise, scope and end month', async () => {
    const view = await render(<NewLoanScreen />);
    await fireEvent.changeText(view.getByLabelText('Loan name'), 'Home loan');
    await fireEvent.changeText(view.getByLabelText('Monthly EMI in rupees'), '42,000');
    await fireEvent.changeText(view.getByLabelText('Last EMI month'), '03/2031');
    await fireEvent.press(view.getByText('Save loan'));
    expect(loans.addLoan).toHaveBeenCalledWith({
      name: 'Home loan',
      lender: null,
      emiAmountPaise: 42000_00,
      scope: 'ours',
      endDate: '2031-03',
    });
  });

  it('won’t save a bad end month and says why', async () => {
    const view = await render(<NewLoanScreen />);
    await fireEvent.changeText(view.getByLabelText('Loan name'), 'Home loan');
    await fireEvent.changeText(view.getByLabelText('Monthly EMI in rupees'), '42000');
    await fireEvent.changeText(view.getByLabelText('Last EMI month'), 'March');
    expect(view.getByText('Use month/year, e.g. 03/2031.')).toBeTruthy();
    await fireEvent.press(view.getByText('Save loan'));
    expect(loans.addLoan).not.toHaveBeenCalled();
  });
});

describe('EMI account switch', () => {
  it('offers to re-sort rows already imported, and reports how many changed', async () => {
    const view = await render(<AccountsScreen />);
    await fireEvent.press(view.getAllByRole('switch')[0]);
    expect(view.getByText("Re-sort this month's rows? Only rows you haven't reviewed yet change.")).toBeTruthy();
    await fireEvent.press(view.getByText('Re-sort rows'));
    expect(persist.reclassifyUnreviewed).toHaveBeenCalledWith(1);
    expect(view.getByText('✓ Re-sorted. 2 rows changed.')).toBeTruthy();
  });
});
