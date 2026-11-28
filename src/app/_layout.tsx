import '../../global.css';

import { Stack, ThemeProvider } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { useAuthListener } from '@/features/auth/use-auth-listener';
import { useAuthStore } from '@/features/auth/auth-store';
import { navigationTheme } from '@/features/theme/navigation-theme';
import { useThemeHydrated } from '@/features/theme/theme-store';
import { useAppColorScheme, useApplyThemePreference } from '@/features/theme/use-theme-preference';
import { Providers } from '@/lib/providers';
import { ContentColumn } from '@/components/screen';

// 描画で例外が出たら、白い画面の代わりにエラーの画面を出す。
export { ErrorBoundary } from '@/components/error-screen';

function RootStack() {
  const colorScheme = useAppColorScheme();
  const themeHydrated = useThemeHydrated();
  useApplyThemePreference();
  useAuthListener();
  const initialized = useAuthStore((state) => state.initialized);
  const isLoggedIn = useAuthStore((state) => state.session !== null);

  // 保存済みセッションの読み込みが終わるまで、画面を出さない (ログイン画面が一瞬見えるのを防ぐ)。
  // 保存済みのテーマも、読み込みが終わるまで待つ (違うテーマが一瞬見えるのを防ぐ)。
  if (!initialized || !themeHydrated) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    // タブバーなど React Navigation の部品は、ここで渡すテーマの色で描かれる。
    <ThemeProvider value={navigationTheme(colorScheme)}>
      {/* 画面・モーダル・下のタブバーをまとめて、同じ幅の中央の列に入れる */}
      <ContentColumn>
        <Stack
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
        >
          <Stack.Protected guard={isLoggedIn}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="profile-setup" />
            <Stack.Screen name="profile-edit" />
            <Stack.Screen name="post/[id]" />
            <Stack.Screen name="user/[handle]" />
            <Stack.Screen name="user/[handle]/following" />
            <Stack.Screen name="user/[handle]/followers" />
            <Stack.Screen name="compose" options={{ presentation: 'modal' }} />
          </Stack.Protected>
          <Stack.Protected guard={!isLoggedIn}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
        </Stack>
      </ContentColumn>
      <StatusBar style={colorScheme === 'light' ? 'dark' : 'light'} />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <Providers>
      <RootStack />
    </Providers>
  );
}
