import { Ionicons } from '@react-native-vector-icons/ionicons';
import { useColorScheme } from 'nativewind';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

import { colorHex } from '@/theme/tokens';

export type IconName = ComponentProps<typeof Ionicons>['name'];

type IconProps = {
  name: IconName;
  color: ColorValue;
  size?: number;
};

// アプリで使うアイコン。中身の部品 (今は Ionicons) を差し替えても、呼ぶ側を変えずに済むよう包む。
// フォントは expo-font で実行時に読むので、Expo Go・Web・開発ビルドのどれでも出る。
// 読み上げは、包む側 (タブ・ボタン) の accessibilityLabel で行う。
export function Icon({ name, color, size = 24 }: IconProps) {
  return <Ionicons name={name} color={color} size={size} testID={`icon-${name}`} />;
}

// アイコンに渡す色 (HEX)。アイコンは className の色を読めないので、今のカラースキームの色のトークンを返す。
// NativeWind のカラースキームは、設定の画面で選んだ値に合わせてある (useApplyThemePreference)。
export function useIconColors() {
  const { colorScheme } = useColorScheme();
  return colorHex[colorScheme === 'dark' ? 'dark' : 'light'];
}
