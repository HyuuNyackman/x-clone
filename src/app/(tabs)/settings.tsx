import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Screen } from '@/components/screen';
import { signOut } from '@/features/auth/auth-api';
import { useAuthStore } from '@/features/auth/auth-store';
import { ThemePicker } from '@/features/theme/theme-picker';
import { confirm } from '@/lib/confirm';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="text-lg font-bold text-foreground">
        {title}
      </Text>
      {children}
    </View>
  );
}

export default function SettingsScreen() {
  const email = useAuthStore((state) => state.session?.user.email);
  const [error, setError] = useState<string | null>(null);

  // 確認で「ログアウト」を選んだときだけログアウトする。
  // 成功するとセッションが消え、ルートガードがログイン画面へ移す。
  const onSignOut = async () => {
    const ok = await confirm({
      title: 'ログアウトしますか',
      confirmLabel: 'ログアウト',
      destructive: true,
    });
    if (!ok) return;

    setError(null);
    try {
      await signOut();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerClassName="gap-8 px-6 py-6">
        <Section title="表示">
          <ThemePicker />
        </Section>

        <Section title="アカウント">
          <View className="gap-1">
            <Text className="text-sm font-bold text-muted">ログイン中のメールアドレス</Text>
            <Text className="text-base text-foreground">{email}</Text>
          </View>
          {error ? <Text className="text-sm text-danger">{error}</Text> : null}
          {/* 戻せない操作なので、一番下に赤い文字で分けて置く。 */}
          <Pressable
            accessibilityRole="button"
            onPress={onSignOut}
            className="mt-4 items-center rounded-full border border-border px-5 py-3 active:opacity-80"
          >
            <Text className="text-base font-bold text-danger">ログアウト</Text>
          </Pressable>
        </Section>
      </ScrollView>
    </Screen>
  );
}
