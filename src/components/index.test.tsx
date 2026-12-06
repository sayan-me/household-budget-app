import { fireEvent, render } from '@testing-library/react-native';

import { Button, ScopePill, SegmentedControl } from './index';

// Screen (not under test) is the only component that needs expo-router; mock it
// so the suite doesn't pull the whole navigation runtime into Jest.
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn() }),
}));

describe('Button', () => {
  it('renders its label and handles presses', async () => {
    const onPress = jest.fn();
    const view = await render(<Button label="Save" onPress={onPress} />);
    fireEvent.press(view.getByRole('button', { name: 'Save' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('exposes the disabled state', async () => {
    const view = await render(<Button label="Save" onPress={() => {}} disabled />);
    const button = view.getByRole('button', { name: 'Save' });
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
  });
});

describe('ScopePill', () => {
  it('always shows the scope as text, never colour alone', async () => {
    const view = await render(<ScopePill scope="mine" />);
    expect(view.getByText('Mine')).toBeTruthy();
  });

  it('shows Ours and Ignore too', async () => {
    const ours = await render(<ScopePill scope="ours" />);
    expect(ours.getByText('Ours')).toBeTruthy();
    const ignore = await render(<ScopePill scope="ignore" />);
    expect(ignore.getByText('Ignore')).toBeTruthy();
  });
});

describe('SegmentedControl', () => {
  it('marks the selected segment in accessibilityState and calls onChange', async () => {
    const onChange = jest.fn();
    const view = await render(
      <SegmentedControl
        options={[
          { value: 'mine', label: 'Mine' },
          { value: 'ours', label: 'Ours' },
        ]}
        value="mine"
        onChange={onChange}
      />
    );

    expect(view.getByRole('button', { name: 'Mine' }).props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(view.getByRole('button', { name: 'Ours' }).props.accessibilityState).toMatchObject({
      selected: false,
    });

    fireEvent.press(view.getByRole('button', { name: 'Ours' }));
    expect(onChange).toHaveBeenCalledWith('ours');
  });
});
