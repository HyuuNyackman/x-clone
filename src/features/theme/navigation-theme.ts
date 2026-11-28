import { DarkTheme, DefaultTheme } from 'expo-router';

import type { ColorScheme } from '@/features/theme/use-theme-preference';
import { colorHex } from '@/theme/tokens';

type NavigationTheme = typeof DefaultTheme;

// React Navigation の部品 (タブバー・ヘッダーなど) に、アプリの色のトークンを渡す。
// ネイティブの部品は CSS 変数を読めないため、HEX で渡す。
function buildNavigationTheme(scheme: ColorScheme): NavigationTheme {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const colors = colorHex[scheme];
  return {
    ...base,
    dark: scheme === 'dark',
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.background,
      text: colors.foreground,
      border: colors.border,
      notification: colors.primary,
    },
  };
}

// 描くたびに作り直すと、テーマを読む部品がすべて描き直されるため、先に作っておく。
const themes = { dark: buildNavigationTheme('dark'), light: buildNavigationTheme('light') };

export function navigationTheme(scheme: ColorScheme): NavigationTheme {
  return themes[scheme];
}
