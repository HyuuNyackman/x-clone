import { Alert, Platform } from 'react-native';

export type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  // 削除やログアウトのような、戻せない操作なら true (iOS で確定のボタンを赤くする)。
  destructive?: boolean;
};

// 確認を出し、確定なら true、キャンセルや閉じたときは false を返す。
// React Native の Alert は Web で何も出さないので、Web は window.confirm を使う。
export function confirm({
  title,
  message,
  confirmLabel = 'OK',
  cancelLabel = 'キャンセル',
  destructive = false,
}: ConfirmOptions): Promise<boolean> {
  if (Platform.OS === 'web') {
    const text = message ? `${title}\n\n${message}` : title;
    return Promise.resolve(typeof window !== 'undefined' && window.confirm(text));
  }

  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: cancelLabel, style: 'cancel', onPress: () => resolve(false) },
        {
          text: confirmLabel,
          style: destructive ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      // Android で外側を押して閉じたときも、キャンセルとして扱う。
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
