import { navigationTheme } from '@/features/theme/navigation-theme';
import { colorHex } from '@/theme/tokens';

test('ダークのとき、ナビゲーションのテーマに暗い背景色が渡る', () => {
  const theme = navigationTheme('dark');
  expect(theme.dark).toBe(true);
  expect(theme.colors.background).toBe('#000000');
  // タブバーの背景
  expect(theme.colors.card).toBe('#000000');
  expect(theme.colors.border).toBe(colorHex.dark.border);
});

test('選択中のタブの色は、アプリの primary のトークンになる', () => {
  expect(navigationTheme('dark').colors.primary).toBe('#1d9bf0');
  expect(navigationTheme('light').colors.primary).toBe('#1d9bf0');
});

test('ライトのとき、明るい背景色が渡る', () => {
  const theme = navigationTheme('light');
  expect(theme.dark).toBe(false);
  expect(theme.colors.background).toBe('#ffffff');
  expect(theme.colors.text).toBe(colorHex.light.foreground);
});
