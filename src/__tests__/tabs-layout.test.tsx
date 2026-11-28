import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import TabsLayout from '@/app/(tabs)/_layout';
import { useUnreadCount } from '@/features/notifications/use-notifications';
import { colorHex } from '@/theme/tokens';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/features/notifications/use-notifications', () => ({
  useUnreadCount: jest.fn(),
  useNotificationsRealtime: jest.fn(),
}));
jest.mock('@/features/profile/use-profile', () => ({
  useProfile: () => ({
    isPending: false,
    data: { id: 'u1', handle: 'alice', displayName: 'Alice' },
  }),
}));
jest.mock('@/features/profile/profile-api', () => ({ needsProfileSetup: () => false }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const tabs = ['ホーム', '検索', '通知', 'ブックマーク', 'プロフィール', '設定'];

const routes = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/home': () => <Text>ホームの画面</Text>,
  '(tabs)/search': () => null,
  '(tabs)/notifications': () => null,
  '(tabs)/bookmarks': () => null,
  '(tabs)/profile': () => null,
  '(tabs)/settings': () => null,
};

function setup(unread: number) {
  jest.mocked(useUnreadCount).mockReturnValue({ data: unread } as never);
}

function tab(label: string) {
  return screen.getByRole('button', { name: new RegExp(`^${label}`) });
}

describe('下のタブ', () => {
  it('各タブに、読み上げ用のラベルがある', async () => {
    setup(0);
    await renderRouter(routes, { initialUrl: '/home' });
    for (const label of tabs) {
      expect(tab(label)).toBeOnTheScreen();
    }
  });

  it('ラベルの文字は出さず、アイコンだけを出す', async () => {
    setup(0);
    await renderRouter(routes, { initialUrl: '/home' });
    for (const label of tabs) {
      expect(screen.queryByText(label)).toBeNull();
    }
  });

  it('未読があると、通知のタブにバッジが出る', async () => {
    setup(3);
    await renderRouter(routes, { initialUrl: '/home' });
    expect(screen.getByText('3')).toBeOnTheScreen();
  });

  it('未読がないと、バッジは出ない', async () => {
    setup(0);
    await renderRouter(routes, { initialUrl: '/home' });
    expect(screen.queryByText('0')).toBeNull();
  });

  it('選択中のタブは塗りつぶし、それ以外は線だけのアイコンになる', async () => {
    setup(0);
    await renderRouter(routes, { initialUrl: '/home' });
    expect(screen.getByTestId('icon-home')).toBeOnTheScreen();
    expect(screen.getByTestId('icon-search-outline')).toBeOnTheScreen();

    await fireEvent.press(tab('検索'));
    expect(screen.getByTestId('icon-home-outline')).toBeOnTheScreen();
    expect(screen.getByTestId('icon-search')).toBeOnTheScreen();
  });

  it('選択していないタブのアイコンは、muted のトークンの色になる', async () => {
    setup(0);
    await renderRouter(routes, { initialUrl: '/home' });
    expect(screen.getByTestId('icon-search-outline')).toHaveStyle({
      color: colorHex.light.muted,
    });
  });
});
