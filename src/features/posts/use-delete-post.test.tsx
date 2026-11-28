import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { deletePost, type Post, type TimelinePage } from '@/features/posts/posts-api';
import { timelineKey, useDeletePost, userPostsKey } from '@/features/posts/use-posts';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/posts/posts-api', () => ({
  ...jest.requireActual('@/features/posts/posts-api'),
  deletePost: jest.fn(),
}));

const post = (id: string): Post => ({
  id,
  entryId: id,
  entryCreatedAt: '2026-11-24T00:00:00Z',
  repostedBy: null,
  authorId: 'u1',
  body: id,
  createdAt: '2026-11-24T00:00:00Z',
  replyCount: 0,
  likeCount: 0,
  likedByMe: false,
  repostCount: 0,
  repostedByMe: false,
  author: { handle: 'a', displayName: 'A', avatarUrl: null },
  media: [],
  isQuote: false,
  quote: null,
});
const data = (...ids: string[]) => ({
  pages: [{ posts: ids.map(post), nextCursor: null } as TimelinePage],
  pageParams: [null],
});
const idsOf = (client: QueryClient, key: readonly unknown[]) =>
  client
    .getQueryData<ReturnType<typeof data>>(key)
    ?.pages.flatMap((page) => page.posts.map((p) => p.id));

async function setup() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  client.setQueryData(timelineKey, data('a', 'b'));
  client.setQueryData(userPostsKey('u1'), data('a', 'b'));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, ...(await renderHook(() => useDeletePost(), { wrapper })) };
}

describe('useDeletePost', () => {
  it('送信中から、タイムラインとプロフィールの投稿一覧の両方から外す', async () => {
    let finish: () => void = () => {};
    jest.mocked(deletePost).mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    const { client, result } = await setup();
    await act(async () => {
      result.current.mutate('a');
    });
    await waitFor(() => expect(idsOf(client, userPostsKey('u1'))).toEqual(['b']));
    expect(idsOf(client, timelineKey)).toEqual(['b']);
    await act(async () => finish());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    client.clear();
  });

  it('失敗したら、両方を元に戻す', async () => {
    jest.mocked(deletePost).mockRejectedValue(new Error('denied'));
    const { client, result } = await setup();
    await act(async () => {
      result.current.mutate('a');
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(idsOf(client, userPostsKey('u1'))).toEqual(['a', 'b']);
    expect(idsOf(client, timelineKey)).toEqual(['a', 'b']);
    client.clear();
  });
});
