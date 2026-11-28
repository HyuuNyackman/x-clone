import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CONTENT_MAX_WIDTH } from '@/theme/layout';

export function Screen({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      {children}
    </View>
  );
}

// アプリ全体 (画面・モーダル・下のタブバー) を、幅を決めた 1 列にして中央に出す。
// 横幅が上限より狭い画面 (スマートフォン) では、横いっぱいのまま。左右の余白は親の背景色になる。
export function ContentColumn({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const wide = width > CONTENT_MAX_WIDTH;

  return (
    <View
      testID="content-column"
      className={wide ? 'flex-1 border-x border-border' : 'flex-1'}
      style={{ width: Math.min(width, CONTENT_MAX_WIDTH), alignSelf: 'center' }}
    >
      {children}
    </View>
  );
}
