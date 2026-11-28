import { act, screen, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import HomeScreen from '@/app/(tabs)/home';
import { useAuthStore } from '@/features/auth/auth-store';
import type { Post } from '@/features/posts/posts-api';
import {
  useBookmarkedIds,
  useDeletePost,
  useFollowingIds,
  useTimeline,
  useToggleBookmark,
  useToggleFollow,
  useToggleLike,
  useToggleRepost,
} from '@/features/posts/use-posts';

jest.mock('@/features/auth/auth-store', () => ({ useAuthStore: jest.fn() }));
jest.mock('@/features/posts/use-posts', () => ({
  authorIdsOf: jest.requireActual('@/features/posts/use-posts').authorIdsOf,
  flattenTimeline: jest.requireActual('@/features/posts/use-posts').flattenTimeline,
  useBookmarkedIds: jest.fn(),
  useDeletePost: jest.fn(),
  useFollowingIds: jest.fn(),
  useTimeline: jest.fn(),
  useToggleBookmark: jest.fn(),
  useToggleFollow: jest.fn(),
  useToggleLike: jest.fn(),
  useToggleRepost: jest.fn(),
}));
// flash-list は ESM のままで jest が読めないので、同じ props を受ける FlatList に差し替える。
jest.mock('@shopify/flash-list', () => ({
  FlashList: jest.requireActual('react-native').FlatList,
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const routes = {
  '(tabs)/home': HomeScreen,
  compose: () => null,
  'post/[id]': () => null,
  'user/[handle]': () => null,
};

const post = (n: number): Post => ({
  id: `p${n}`,
  entryId: `p${n}`,
  entryCreatedAt: '2026-11-25T00:00:00Z',
  repostedBy: null,
  authorId: 'u2',
  body: `投稿 ${n}`,
  createdAt: '2026-11-25T00:00:00Z',
  replyCount: 0,
  likeCount: 0,
  likedByMe: false,
  repostCount: 0,
  repostedByMe: false,
  author: { handle: 'alice', displayName: 'Alice', avatarUrl: null },
  media: [],
  isQuote: false,
  quote: null,
});

function setup(
  overrides: Record<string, unknown> = {},
  errors: { like?: Error; follow?: Error; bookmark?: Error; remove?: Error } = {},
) {
  jest
    .mocked(useAuthStore)
    .mockImplementation(((selector: (s: unknown) => unknown) =>
      selector({ session: { user: { id: 'u1' } } })) as never);
  jest.mocked(useTimeline).mockReturnValue({
    data: { pages: [{ posts: [post(1), post(2)], nextCursor: null }], pageParams: [null] },
    isPending: false,
    isError: false,
    isRefetching: false,
    isFetchingNextPage: false,
    hasNextPage: false,
    fetchNextPage: jest.fn(),
    refetch: jest.fn(),
    ...overrides,
  } as never);
  const mutation = (error?: Error) =>
    ({ mutate: jest.fn(), isError: error !== undefined, error: error ?? null }) as never;
  jest.mocked(useDeletePost).mockReturnValue(mutation(errors.remove));
  jest.mocked(useToggleLike).mockReturnValue(mutation(errors.like));
  jest.mocked(useToggleRepost).mockReturnValue({ mutate: jest.fn(), isError: false } as never);
  jest.mocked(useToggleFollow).mockReturnValue(mutation(errors.follow));
  jest.mocked(useToggleBookmark).mockReturnValue(mutation(errors.bookmark));
  jest.mocked(useBookmarkedIds).mockReturnValue({ data: [] } as never);
  jest.mocked(useFollowingIds).mockReturnValue({ data: [] } as never);
}

beforeEach(() => jest.clearAllMocks());

describe('ホーム画面', () => {
  it('データベースの接続確認の表示を出さない', async () => {
    setup();
    await renderRouter(routes, { initialUrl: '/home' });
    expect(screen.getByText('ホーム')).toBeTruthy();
    expect(screen.queryByText(/データベース/)).toBeNull();
    expect(screen.queryByText(/接続/)).toBeNull();
  });

  it('タイムラインの投稿を出す', async () => {
    setup();
    await renderRouter(routes, { initialUrl: '/home' });
    expect(screen.getByText('投稿 1')).toBeTruthy();
    expect(screen.getByText('投稿 2')).toBeTruthy();
  });

  it('他人の投稿のリポストには削除ボタンを出さず、元の投稿が自分のときだけ出す', async () => {
    const reposted = (n: number, authorId: string): Post => ({
      ...post(n),
      entryId: `r${n}`,
      authorId,
      repostedBy: { id: 'u3', handle: 'carol', displayName: 'Carol' },
    });
    setup({
      data: {
        pages: [{ posts: [reposted(1, 'u2'), reposted(2, 'u1')], nextCursor: null }],
        pageParams: [null],
      },
    });
    await renderRouter(routes, { initialUrl: '/home' });
    expect(screen.getAllByText('Carol さんがリポスト')).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: '投稿を削除' })).toHaveLength(1);
  });

  it('タイムラインの読み込みに失敗すると、その文を出す', async () => {
    setup({ isError: true, error: new Error('読み込めませんでした') });
    await renderRouter(routes, { initialUrl: '/home' });
    expect(screen.getByTestId('timeline-error')).toHaveTextContent('読み込めませんでした');
  });

  it('2 つの操作が失敗すると、2 つの文が 1 か所に出る', async () => {
    setup(
      {},
      { like: new Error('いいねできませんでした'), remove: new Error('削除できませんでした') },
    );
    await renderRouter(routes, { initialUrl: '/home' });
    const box = screen.getByTestId('action-errors');
    expect(within(box).getByText('いいねできませんでした')).toBeOnTheScreen();
    expect(within(box).getByText('削除できませんでした')).toBeOnTheScreen();
    expect(screen.queryByTestId('timeline-error')).not.toBeOnTheScreen();
  });

  it('同じ失敗の文は、重ねて出さない', async () => {
    setup(
      {},
      { like: new Error('通信できませんでした'), bookmark: new Error('通信できませんでした') },
    );
    await renderRouter(routes, { initialUrl: '/home' });
    expect(screen.getAllByText('通信できませんでした')).toHaveLength(1);
  });

  it('失敗がなければ、失敗の文を出さない', async () => {
    setup();
    await renderRouter(routes, { initialUrl: '/home' });
    expect(screen.queryByTestId('action-errors')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('timeline-error')).not.toBeOnTheScreen();
  });

  it('裏の読み直しではインジケーターを出さず、引っぱったときだけ出す', async () => {
    let finish: () => void = () => {};
    const refetch = jest.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    setup({ isRefetching: true, refetch });
    await renderRouter(routes, { initialUrl: '/home' });
    const control = () =>
      screen.getByTestId('timeline-list').props.refreshControl.props as {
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
