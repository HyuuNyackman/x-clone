import { screen } from '@testing-library/react-native';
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
  quote: null,
});

function setup(overrides: Record<string, unknown> = {}) {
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
  const mutation = { mutate: jest.fn(), isError: false } as never;
  jest.mocked(useDeletePost).mockReturnValue(mutation);
  jest.mocked(useToggleLike).mockReturnValue(mutation);
  jest.mocked(useToggleFollow).mockReturnValue(mutation);
  jest.mocked(useToggleBookmark).mockReturnValue(mutation);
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

  it('タイムラインの読み込みに失敗すると、その文を出す', async () => {
    setup({ isError: true, error: new Error('読み込めませんでした') });
    await renderRouter(routes, { initialUrl: '/home' });
    expect(screen.getByTestId('timeline-error')).toHaveTextContent('読み込めませんでした');
  });
});
