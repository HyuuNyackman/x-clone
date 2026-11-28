import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { repostPost, unrepostPost, type Post, type TimelinePage } from '@/features/posts/posts-api';
import {
  applyRepost,
  followingTimelineKey,
  postKey,
  timelineKey,
  useToggleRepost,
  userPostsKey,
} from '@/features/posts/use-posts';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/auth/auth-store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) =>
    selector({ session: { user: { id: 'me' } } }),
}));
jest.mock('@/features/posts/posts-api', () => ({
  ...jest.requireActual('@/features/posts/posts-api'),
  repostPost: jest.fn(),
  unrepostPost: jest.fn(),
}));

const post = (id: string, entryId = id, over: Partial<Post> = {}): Post => ({
  id,
  entryId,
  entryCreatedAt: '2026-11-24T00:00:00Z',
  repostedBy: null,
  authorId: 'u1',
  body: id,
  createdAt: '2026-11-24T00:00:00Z',
  replyCount: 0,
  likeCount: 0,
  likedByMe: false,
  repostCount: 1,
  repostedByMe: false,
  author: { handle: 'a', displayName: 'A', avatarUrl: null },
  media: [],
  isQuote: false,
  quote: null,
  ...over,
});
const data = (...posts: Post[]) => ({
  pages: [{ posts, nextCursor: null } as TimelinePage],
  pageParams: [null],
});
const stateOf = (client: QueryClient, key: readonly unknown[]) =>
  client
    .getQueryData<ReturnType<typeof data>>(key)
    ?.pages.flatMap((page) => page.posts.map((p) => [p.entryId, p.repostCount, p.repostedByMe]));

async function setup() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  // 同じ投稿 a が、元の投稿とリポストの 2 つのエントリで出ている。
  client.setQueryData(timelineKey, data(post('a', 'r1'), post('a'), post('b')));
  client.setQueryData(userPostsKey('u1'), data(post('a')));
  client.setQueryData(postKey('a'), post('a'));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, ...(await renderHook(() => useToggleRepost(), { wrapper })) };
}

beforeEach(() => jest.clearAllMocks());

describe('applyRepost', () => {
  it('数を ±1 し、0 未満にはしない。同じ状態なら変えない', () => {
    const p = post('a');
    expect(applyRepost(p, true)).toMatchObject({ repostCount: 2, repostedByMe: true });
    expect(applyRepost(p, false)).toBe(p);
    expect(
      applyRepost(post('a', 'a', { repostedByMe: true, repostCount: 0 }), false),
    ).toMatchObject({
      repostCount: 0,
      repostedByMe: false,
    });
  });
});

describe('useToggleRepost', () => {
  it('送信中から、同じ id のすべてのエントリと詳細の数と状態を変える', async () => {
    let finish: () => void = () => {};
    jest.mocked(repostPost).mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    const { client, result } = await setup();
    await act(async () => {
      result.current.mutate({ postId: 'a', reposted: true });
    });
    await waitFor(() =>
      expect(stateOf(client, timelineKey)).toEqual([
        ['r1', 2, true],
        ['a', 2, true],
        ['b', 1, false],
      ]),
    );
    expect(stateOf(client, userPostsKey('u1'))).toEqual([['a', 2, true]]);
    expect(client.getQueryData<Post>(postKey('a'))).toMatchObject({
      repostCount: 2,
      repostedByMe: true,
    });
    expect(repostPost).toHaveBeenCalledWith('me', 'a');
    await act(async () => finish());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    client.clear();
  });

  it('取り消しは unrepostPost を呼び、数を減らす', async () => {
    jest.mocked(unrepostPost).mockResolvedValue();
    const { client, result } = await setup();
    client.setQueryData(timelineKey, data(post('a', 'a', { repostedByMe: true, repostCount: 2 })));
    await act(async () => {
      result.current.mutate({ postId: 'a', reposted: false });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(unrepostPost).toHaveBeenCalledWith('me', 'a');
    client.clear();
  });

  it('失敗したら、元に戻す', async () => {
    jest.mocked(repostPost).mockRejectedValue(new Error('denied'));
    const { client, result } = await setup();
    await act(async () => {
      result.current.mutate({ postId: 'a', reposted: true });
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(stateOf(client, timelineKey)).toEqual([
      ['r1', 1, false],
      ['a', 1, false],
      ['b', 1, false],
    ]);
    expect(client.getQueryData<Post>(postKey('a'))).toMatchObject({ repostedByMe: false });
    client.clear();
  });

  it('完了後に、フォロー中のタイムラインと自分のプロフィールの一覧を取り直す', async () => {
    jest.mocked(repostPost).mockResolvedValue();
    const { client, result } = await setup();
    client.setQueryData(followingTimelineKey, data(post('a')));
    const spy = jest.spyOn(client, 'invalidateQueries');
    await act(async () => {
      result.current.mutate({ postId: 'a', reposted: true });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const keys = spy.mock.calls.map((c) => c[0]?.queryKey);
    expect(keys).toContainEqual(followingTimelineKey);
    expect(keys).toContainEqual(['posts', 'user']);
    client.clear();
  });
});
