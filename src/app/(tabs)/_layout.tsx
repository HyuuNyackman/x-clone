import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, type ColorValue, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { badgeLabel } from '@/features/notifications/notification-text';
import {
  useNotificationsRealtime,
  useUnreadCount,
} from '@/features/notifications/use-notifications';
import { needsProfileSetup } from '@/features/profile/profile-api';
import { useProfile } from '@/features/profile/use-profile';
import { useAppColorScheme } from '@/features/theme/use-theme-preference';
import { colorHex } from '@/theme/tokens';

// 描画で例外が出たら、白い画面の代わりにエラーの画面を出す。
export { ErrorBoundary } from '@/components/error-screen';

// 選択中は塗りつぶし、それ以外は線だけのアイコンにする。
function tabIcon(name: IconName, outline: IconName) {
  function TabIcon({
    focused,
    color,
    size,
  }: {
    focused: boolean;
    color: ColorValue;
    size: number;
  }) {
    return <Icon name={focused ? name : outline} color={color} size={size} />;
  }
  return TabIcon;
}

// ラベルの文字を出さないので、読み上げのラベルを title で明示する。
// 指定しないと、React Navigation は iOS でだけ title から作り、Web と Android ではアイコンの文字が名前になる。
function tabOptions(title: string, name: IconName, outline: IconName) {
  return { title, tabBarAccessibilityLabel: title, tabBarIcon: tabIcon(name, outline) };
}

const tabs = {
  home: tabOptions('ホーム', 'home', 'home-outline'),
  search: tabOptions('検索', 'search', 'search-outline'),
  notifications: tabOptions('通知', 'notifications', 'notifications-outline'),
  bookmarks: tabOptions('ブックマーク', 'bookmark', 'bookmark-outline'),
  profile: tabOptions('プロフィール', 'person', 'person-outline'),
  settings: tabOptions('設定', 'settings', 'settings-outline'),
};

export default function TabsLayout() {
  const profile = useProfile();
  const unread = useUnreadCount().data;
  const colorScheme = useAppColorScheme();
  // 通知の INSERT だけを購読する。タブにいる間だけつなぐ。
  useNotificationsRealtime();

  if (profile.isPending) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator />
      </View>
    );
  }

  // 初回ログイン直後は、handle と表示名の設定を先に済ませる。
  // 読み込みに失敗したときは、アプリを使えなくならないよう、そのままタブを出す。
  if (profile.data && needsProfileSetup(profile.data)) {
    return <Redirect href="/profile-setup" />;
  }

  return (
    // 6 つのタブはアイコンだけにする。
    // 選択中の色はテーマの primary、それ以外は muted のトークン。
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarInactiveTintColor: colorHex[colorScheme].muted,
      }}
    >
      <Tabs.Screen name="home" options={tabs.home} />
      <Tabs.Screen name="search" options={tabs.search} />
      <Tabs.Screen
        name="notifications"
        options={{ ...tabs.notifications, tabBarBadge: badgeLabel(unread) }}
      />
      <Tabs.Screen name="bookmarks" options={tabs.bookmarks} />
      <Tabs.Screen name="profile" options={tabs.profile} />
      <Tabs.Screen name="settings" options={tabs.settings} />
    </Tabs>
  );
}
