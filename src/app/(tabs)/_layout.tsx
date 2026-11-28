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

const icons = {
  home: tabIcon('home', 'home-outline'),
  search: tabIcon('search', 'search-outline'),
  notifications: tabIcon('notifications', 'notifications-outline'),
  bookmarks: tabIcon('bookmark', 'bookmark-outline'),
  profile: tabIcon('person', 'person-outline'),
  settings: tabIcon('settings', 'settings-outline'),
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
    // 6 つのタブはアイコンだけにする。title は読み上げのラベル (tabBarAccessibilityLabel) に使われる。
    // 選択中の色はテーマの primary、それ以外は muted のトークン。
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarInactiveTintColor: colorHex[colorScheme].muted,
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'ホーム', tabBarIcon: icons.home }} />
      <Tabs.Screen name="search" options={{ title: '検索', tabBarIcon: icons.search }} />
      <Tabs.Screen
        name="notifications"
        options={{
          title: '通知',
          tabBarIcon: icons.notifications,
          tabBarBadge: badgeLabel(unread),
        }}
      />
      <Tabs.Screen
        name="bookmarks"
        options={{ title: 'ブックマーク', tabBarIcon: icons.bookmarks }}
      />
      <Tabs.Screen name="profile" options={{ title: 'プロフィール', tabBarIcon: icons.profile }} />
      <Tabs.Screen name="settings" options={{ title: '設定', tabBarIcon: icons.settings }} />
    </Tabs>
  );
}
