import { type ErrorBoundaryProps, router } from 'expo-router';
import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';

// 画面の描画で例外が出たときに、白い画面の代わりに出す画面。
// ルートのファイルから `export { ErrorBoundary } from '@/components/error-screen'` で使う。
// Expo Router は、例外を出したルートから一番近い親の ErrorBoundary でこれを描く。
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  // 前の画面が無ければ (URL で直接開いたときなど) ホームに戻る。BackButton と同じ動き。
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  return (
    <Screen>
      <View className="flex-1 items-center justify-center gap-4 px-6">
        <Text accessibilityRole="header" className="text-xl font-bold text-foreground">
          画面を表示できませんでした
        </Text>
        <Text className="text-center text-muted">
          問題が起きました。やり直すか、前の画面に戻ってください。
        </Text>
        {__DEV__ ? <Text className="text-center text-sm text-danger">{error.message}</Text> : null}
        <View className="w-full max-w-xs gap-3">
          <Button label="やり直す" onPress={() => void retry()} />
          <Button label="戻る" variant="outline" onPress={back} />
        </View>
      </View>
    </Screen>
  );
}
