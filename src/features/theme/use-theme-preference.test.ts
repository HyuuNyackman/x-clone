import { act, renderHook } from '@testing-library/react-native';

import { useThemeStore } from '@/features/theme/theme-store';
import { resolveColorScheme, useAppColorScheme } from '@/features/theme/use-theme-preference';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// 端末のカラースキームを差し替える
const mockSystemScheme = jest.fn<'light' | 'dark' | null, []>(() => 'light');
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockSystemScheme(),
}));

describe('resolveColorScheme', () => {
  test('ライト・ダークを選んだら、端末の設定に関係なくそれに従う', () => {
    expect(resolveColorScheme('light', 'dark')).toBe('light');
    expect(resolveColorScheme('dark', 'light')).toBe('dark');
  });

  test('「端末に合わせる」のとき、端末のカラースキームに従う', () => {
    expect(resolveColorScheme('system', 'dark')).toBe('dark');
    expect(resolveColorScheme('system', 'light')).toBe('light');
    expect(resolveColorScheme('system', null)).toBe('light');
  });
});

describe('useAppColorScheme', () => {
  afterEach(async () => {
    mockSystemScheme.mockReturnValue('light');
    await act(() => useThemeStore.getState().setPreference('system'));
  });

  test('「端末に合わせる」のとき、端末の設定が変わるとアプリも変わる', async () => {
    mockSystemScheme.mockReturnValue('light');
    await act(() => useThemeStore.getState().setPreference('system'));
    const { result, rerender } = await renderHook(() => useAppColorScheme());
    expect(result.current).toBe('light');

    mockSystemScheme.mockReturnValue('dark');
    await rerender({});
    expect(result.current).toBe('dark');
  });

  test('ダークを選ぶと、端末がライトでもダークになる', async () => {
    mockSystemScheme.mockReturnValue('light');
    await act(() => useThemeStore.getState().setPreference('dark'));
    const { result } = await renderHook(() => useAppColorScheme());
    expect(result.current).toBe('dark');
  });
});
