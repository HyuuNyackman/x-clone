import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Text } from 'react-native';

import RootLayout from '@/app/_layout';
import { useAuthStore } from '@/features/auth/auth-store';

jest.mock('../../global.css', () => ({}));
// 本物のルートのレイアウト (Stack.Protected) を使い、ログイン状態だけを差し替える。
jest.mock('@/features/auth/auth-store', () => ({ useAuthStore: jest.fn() }));
jest.mock('@/features/auth/use-auth-listener', () => ({ useAuthListener: jest.fn() }));
jest.mock('@/features/theme/theme-store', () => ({ useThemeHydrated: () => true }));
jest.mock('@/features/theme/use-theme-preference', () => ({
  useAppColorScheme: () => 'light',
  useApplyThemePreference: jest.fn(),
}));
jest.mock('@/lib/providers', () => ({
  Providers: ({ children }: { children: ReactNode }) => children,
}));

const routes = {
  _layout: RootLayout,
  '(auth)/login': () => <Text>ログイン画面</Text>,
  '(tabs)/home': () => <Text>ホーム</Text>,
  'user/[handle]': () => <Text>プロフィール</Text>,
  'user/[handle]/following': () => <Text>フォロー中の一覧</Text>,
  'user/[handle]/followers': () => <Text>フォロワーの一覧</Text>,
};

function signIn(loggedIn: boolean) {
  jest.mocked(useAuthStore).mockImplementation(((selector: (s: unknown) => unknown) =>
    selector({
      initialized: true,
      session: loggedIn ? { user: { id: 'a1000000-0000-0000-0000-000000000001' } } : null,
    })) as never);
}

describe('フォロー中・フォロワーの一覧のルートガード', () => {
  it.each(['/user/bob/following', '/user/bob/followers'])(
    '未ログインでは %s を開けない',
    async (url) => {
      signIn(false);
      await renderRouter(routes, { initialUrl: url });
      expect(screen.queryByText('フォロー中の一覧')).toBeNull();
      expect(screen.queryByText('フォロワーの一覧')).toBeNull();
    },
  );

  it('ログイン中なら開ける', async () => {
    signIn(true);
    await renderRouter(routes, { initialUrl: '/user/bob/following' });
    expect(screen.getByText('フォロー中の一覧')).toBeTruthy();
  });
});
