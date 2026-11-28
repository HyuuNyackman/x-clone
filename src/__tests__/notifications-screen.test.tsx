import { act, screen, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import NotificationsScreen from '@/app/(tabs)/notifications';
import type { AppNotification } from '@/features/notifications/notifications-api';
import {
  useMarkAllRead,
  useMarkRead,
  useNotifications,
  useUnreadCount,
} from '@/features/notifications/use-notifications';

jest.mock('@/features/notifications/use-notifications', () => ({
  useMarkAllRead: jest.fn(),
  useMarkRead: jest.fn(),
  useNotifications: jest.fn(),
  useUnreadCount: jest.fn(),
}));
// flash-list は ESM のままで jest が読めないので、同じ props を受ける FlatList に差し替える。
jest.mock('@shopify/flash-list', () => ({
  FlashList: jest.requireActual('react-native').FlatList,
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const routes = {
  '(tabs)/notifications': NotificationsScreen,
  'post/[id]': () => null,
  'user/[handle]': () => null,
};

const notification: AppNotification = {
  id: 'n1',
  type: 'like',
  actor: { handle: 'alice', displayName: 'Alice', avatarUrl: null },
  postId: 'p1',
  postBody: '投稿の本文',
  read: false,
  createdAt: '2026-11-25T00:00:00Z',
};

function setup(
  overrides: Record<string, unknown> = {},
  errors: { markRead?: Error; markAllRead?: Error } = {},
) {
  jest.mocked(useNotifications).mockReturnValue({
    data: [notification],
    isPending: false,
    isError: false,
    error: null,
    isRefetching: false,
    refetch: jest.fn(),
    ...overrides,
  } as never);
  jest.mocked(useUnreadCount).mockReturnValue({ data: 1 } as never);
  const mutation = (error?: Error) =>
    ({ mutate: jest.fn(), isPending: false, isError: !!error, error: error ?? null }) as never;
  jest.mocked(useMarkRead).mockReturnValue(mutation(errors.markRead));
  jest.mocked(useMarkAllRead).mockReturnValue(mutation(errors.markAllRead));
}

beforeEach(() => jest.clearAllMocks());

describe('通知画面', () => {
  it('一覧の読み込みに失敗すると、その文を読み込みの失敗として出す', async () => {
    setup({ isError: true, error: new Error('通知を読み込めませんでした') });
    await renderRouter(routes, { initialUrl: '/notifications' });
    expect(screen.getByTestId('load-errors')).toHaveTextContent('通知を読み込めませんでした');
    expect(screen.queryByTestId('action-errors')).not.toBeOnTheScreen();
  });

  it('2 つの操作が失敗すると、2 つの文が 1 か所に出る', async () => {
    setup(
      {},
      {
        markRead: new Error('既読にできませんでした'),
        markAllRead: new Error('すべて既読にできませんでした'),
      },
    );
    await renderRouter(routes, { initialUrl: '/notifications' });
    const box = screen.getByTestId('action-errors');
    expect(within(box).getByText('既読にできませんでした')).toBeOnTheScreen();
    expect(within(box).getByText('すべて既読にできませんでした')).toBeOnTheScreen();
  });

  it('失敗がなければ、失敗の文を出さない', async () => {
    setup();
    await renderRouter(routes, { initialUrl: '/notifications' });
    expect(screen.queryByTestId('load-errors')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('action-errors')).not.toBeOnTheScreen();
  });

  it('裏の読み直しではインジケーターを出さず、引っぱったときだけ出す', async () => {
    let finish: () => void = () => {};
    const refetch = jest.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    setup({ isRefetching: true, refetch });
    await renderRouter(routes, { initialUrl: '/notifications' });
    const control = () =>
      screen.getByTestId('notifications-list').props.refreshControl.props as {
        refreshing: boolean;
        onRefresh: () => void;
      };
    expect(control().refreshing).toBe(false);

    await act(async () => control().onRefresh());
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(control().refreshing).toBe(true);

    await act(async () => finish());
    expect(control().refreshing).toBe(false);
  });
});
