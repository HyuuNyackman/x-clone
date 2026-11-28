import type { Session } from '@supabase/supabase-js';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import SettingsScreen from '@/app/(tabs)/settings';
import { signOut } from '@/features/auth/auth-api';
import { useAuthStore } from '@/features/auth/auth-store';
import { useThemeStore } from '@/features/theme/theme-store';
import { confirm } from '@/lib/confirm';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/features/auth/auth-api', () => ({ signOut: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/confirm', () => ({ confirm: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const mockSignOut = jest.mocked(signOut);
const mockConfirm = jest.mocked(confirm);

afterEach(async () => {
  jest.clearAllMocks();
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

test('「表示」「アカウント」の見出しと、ログイン中のメールアドレスが出る', async () => {
  useAuthStore.setState({ session: { user: { email: 'me@example.com' } } as Session });
  await render(<SettingsScreen />);

  expect(screen.getByRole('header', { name: '表示' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'アカウント' })).toBeOnTheScreen();
  expect(screen.getByText('me@example.com')).toBeOnTheScreen();
  useAuthStore.setState({ session: null });
});

test('ログアウトを押すと確認が出て、キャンセルならログアウトしない', async () => {
  mockConfirm.mockResolvedValue(false);
  await render(<SettingsScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'ログアウト' }));

  await waitFor(() =>
    expect(mockConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ confirmLabel: 'ログアウト', destructive: true }),
    ),
  );
  expect(mockSignOut).not.toHaveBeenCalled();
});

test('確認で「ログアウト」を選ぶと、ログアウトを 1 回呼ぶ', async () => {
  mockConfirm.mockResolvedValue(true);
  mockSignOut.mockResolvedValue(undefined);
  await render(<SettingsScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'ログアウト' }));

  await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
});

test('ログアウトに失敗すると、エラーの文が出る', async () => {
  mockConfirm.mockResolvedValue(true);
  mockSignOut.mockRejectedValue(new Error('通信に失敗しました'));
  await render(<SettingsScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'ログアウト' }));

  expect(await screen.findByText('通信に失敗しました')).toBeOnTheScreen();
});
