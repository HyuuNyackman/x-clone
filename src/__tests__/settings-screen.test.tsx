import { act, fireEvent, render, screen } from '@testing-library/react-native';

import SettingsScreen from '@/app/(tabs)/settings';
import { useThemeStore } from '@/features/theme/theme-store';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/features/auth/auth-api', () => ({ signOut: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

afterEach(async () => {
  await act(() => useThemeStore.getState().setPreference('system'));
});

function selected(label: string) {
  return screen.getByRole('radio', { name: label }).props.accessibilityState?.selected;
}

test('最初は「端末に合わせる」だけが選択中になる', async () => {
  await render(<SettingsScreen />);
  expect(selected('端末に合わせる')).toBe(true);
  expect(selected('ライト')).toBe(false);
  expect(selected('ダーク')).toBe(false);
});

test('「ライト」を選ぶと、「ライト」だけが選択中の表示になる', async () => {
  await render(<SettingsScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'ライト' }));

  expect(useThemeStore.getState().preference).toBe('light');
  expect(selected('ライト')).toBe(true);
  expect(selected('ダーク')).toBe(false);
  expect(selected('端末に合わせる')).toBe(false);
});

test('「ダーク」を選ぶと、「ダーク」だけが選択中の表示になる', async () => {
  await render(<SettingsScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'ダーク' }));

  expect(selected('ダーク')).toBe(true);
  expect(selected('ライト')).toBe(false);
});
