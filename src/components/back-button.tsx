import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { Icon, useIconColors } from '@/components/icon';

// 画面の上の左に置く「戻る」の矢印。前の画面が無ければ (URL で直接開いたときなど) ホームに戻る。
export function BackButton() {
  const colors = useIconColors();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="戻る"
      onPress={back}
      hitSlop={8}
      className="-ml-2 rounded-full p-2 active:opacity-60"
    >
      <Icon name="arrow-back" color={colors.foreground} size={22} />
    </Pressable>
  );
}
