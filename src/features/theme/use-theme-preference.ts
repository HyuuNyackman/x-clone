import { useColorScheme } from 'nativewind';
import { useEffect } from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';

import { type ThemePreference, useThemeStore } from '@/features/theme/theme-store';

export type ColorScheme = 'light' | 'dark';

// 「端末に合わせる」のときだけ、端末のカラースキームに従う。端末から取れなければライトにする。
export function resolveColorScheme(
  preference: ThemePreference,
  system: string | null | undefined,
): ColorScheme {
  if (preference !== 'system') return preference;
  return system === 'dark' ? 'dark' : 'light';
}

// ストアの設定を NativeWind のカラースキームへ反映する
export function useApplyThemePreference() {
  const preference = useThemeStore((state) => state.preference);
  const { setColorScheme } = useColorScheme();

  useEffect(() => {
    setColorScheme(preference);
  }, [preference, setColorScheme]);
}

// 今のアプリのカラースキーム。端末の設定が変わると、React Native の useColorScheme が更新を伝える。
export function useAppColorScheme(): ColorScheme {
  const preference = useThemeStore((state) => state.preference);
  const system = useSystemColorScheme();
  return resolveColorScheme(preference, system);
}
