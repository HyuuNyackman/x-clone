import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import FollowersScreen from '@/app/user/[handle]/followers';
import FollowingScreen from '@/app/user/[handle]/following';
import { useAuthStore } from '@/features/auth/auth-store';
import { fetchFollowingIds, followUser, unfollowUser } from '@/features/posts/posts-api';
import {
  fetchFollowCounts,
  fetchFollowList,
  fetchProfileByHandle,
  type Profile,
} from '@/features/profile/profile-api';

// React Query は本物を使い、Supabase を読む API だけを差し替える。
jest.mock('@/features/profile/profile-api', () => ({
  ...jest.requireActual('@/features/profile/profile-api'),
  fetchProfileByHandle: jest.fn(),
  fetchFollowCounts: jest.fn(),
  fetchFollowList: jest.fn(),
}));
jest.mock('@/features/posts/posts-api', () => ({
  ...jest.requireActual('@/features/posts/posts-api'),
  fetchFollowingIds: jest.fn(),
  followUser: jest.fn(),
  unfollowUser: jest.fn(),
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/auth/auth-store', () => ({ useAuthStore: jest.fn() }));

const ME = 'a1000000-0000-0000-0000-000000000001';

function user(id: string, handle: string, displayName: string): Profile {
  return { id, handle, displayName, avatarUrl: null, bio: '' };
}

const me = user(ME, 'me', 'Me');
const bob = user('b2000000-0000-0000-0000-000000000002', 'bob', 'Bob');
const carol = user('c3000000-0000-0000-0000-000000000003', 'carol', 'Carol');
const dave = user('d4000000-0000-0000-0000-000000000004', 'dave', 'Dave');

const routes = {
  'user/[handle]/following': FollowingScreen,
  'user/[handle]/followers': FollowersScreen,
  'user/[handle]': () => null,
  home: () => null,
};

function render(initialUrl: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderRouter(routes, { initialUrl, wrapper });
}

beforeEach(() => {
  jest.resetAllMocks();
  jest
    .mocked(useAuthStore)
    .mockImplementation(((selector: (s: unknown) => unknown) =>
      selector({ session: { user: { id: ME } } })) as never);
  jest
    .mocked(fetchProfileByHandle)
    .mockImplementation(async (handle) => ({ me, bob })[handle] ?? null);
  jest.mocked(fetchFollowCounts).mockResolvedValue({ following: 0, followers: 0 });
  jest.mocked(fetchFollowList).mockResolvedValue({ users: [], nextCursor: null });
  jest.mocked(fetchFollowingIds).mockResolvedValue([]);
  jest.mocked(followUser).mockResolvedValue(undefined);
  jest.mocked(unfollowUser).mockResolvedValue(undefined);
});

describe('フォロー中・フォロワーの一覧', () => {
  it('フォロー中が 0 件のとき、空の表示が出る', async () => {
    await render('/user/bob/following');
    expect(await screen.findByText('まだ誰もフォローしていません')).toBeTruthy();
    expect(fetchFollowList).toHaveBeenCalledWith(bob.id, 'following', null);
  });

  it('フォロワーが 0 件のとき、空の表示が出る', async () => {
    await render('/user/bob/followers');
    expect(await screen.findByText('まだフォロワーがいません')).toBeTruthy();
    expect(fetchFollowList).toHaveBeenCalledWith(bob.id, 'followers', null);
  });

  it('一覧が新しい順に出て、末尾で次のページを読む', async () => {
    const cursor = { createdAt: '2026-11-26T00:00:00Z', userId: carol.id };
    jest
      .mocked(fetchFollowList)
      .mockResolvedValueOnce({ users: [carol, dave], nextCursor: cursor })
      .mockResolvedValueOnce({ users: [me], nextCursor: null });
    await render('/user/bob/following');

    expect(await screen.findByText('Carol')).toBeTruthy();
    const rows = () => screen.getAllByRole('link').map((n) => n.props.accessibilityLabel);
    expect(rows()).toEqual(['Carol @carol', 'Dave @dave']);
    expect(screen.queryByText('Me')).toBeNull();

    await fireEvent(screen.getByTestId('follow-list'), 'onEndReached');
    expect(await screen.findByText('Me')).toBeTruthy();
    expect(rows()).toEqual(['Carol @carol', 'Dave @dave', 'Me @me']);
    expect(fetchFollowList).toHaveBeenLastCalledWith(bob.id, 'following', cursor);
  });

  it('行は API が返した順 (新しい順) に並ぶ', async () => {
    jest.mocked(fetchFollowList).mockResolvedValue({ users: [dave, carol], nextCursor: null });
    await render('/user/bob/followers');
    await screen.findByText('Dave');
    const rows = screen.getAllByRole('link').map((n) => n.props.accessibilityLabel);
    expect(rows).toEqual(['Dave @dave', 'Carol @carol']);
  });

  it('フォローしていない人の行で「フォロー」を押すと、フォロー中になり、数が増える', async () => {
    // 自分のフォロワーの一覧。Carol をフォローし返すと、自分のフォロー中の数が 1 増える。
    let following = 0;
    jest.mocked(fetchFollowCounts).mockImplementation(async () => ({ following, followers: 1 }));
    jest.mocked(fetchFollowList).mockResolvedValue({ users: [carol], nextCursor: null });
    jest.mocked(followUser).mockImplementation(async () => {
      following = 1;
    });
    jest.mocked(fetchFollowingIds).mockImplementation(async () => (following ? [carol.id] : []));
    await render('/user/me/followers');

    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'フォロー中' })).toHaveTextContent('0 フォロー中'),
    );
    await fireEvent.press(await screen.findByRole('button', { name: 'フォロー' }));

    expect(followUser).toHaveBeenCalledWith(ME, carol.id);
    expect(await screen.findByRole('button', { name: 'フォロー中' })).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'フォロー中' })).toHaveTextContent('1 フォロー中'),
    );
  });

  it('自分の行には、ボタンが出ない', async () => {
    jest.mocked(fetchFollowList).mockResolvedValue({ users: [me], nextCursor: null });
    await render('/user/bob/followers');
    expect(await screen.findByText('Me')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'フォロー' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'フォロー中' })).toBeNull();
  });

  it('フォロー中の人の行は「フォロー中」で、押すと解除になる', async () => {
    jest.mocked(fetchFollowList).mockResolvedValue({ users: [carol], nextCursor: null });
    jest.mocked(fetchFollowingIds).mockResolvedValue([carol.id]);
    await render('/user/bob/followers');
    await fireEvent.press(await screen.findByRole('button', { name: 'フォロー中' }));
    expect(unfollowUser).toHaveBeenCalledWith(ME, carol.id);
  });

  it('行を押すと、そのユーザーのページへ移る', async () => {
    jest.mocked(fetchFollowList).mockResolvedValue({ users: [carol], nextCursor: null });
    await render('/user/bob/following');
    await fireEvent.press(await screen.findByRole('link', { name: 'Carol @carol' }));
    expect(screen).toHavePathname('/user/carol');
  });

  it('タブで、フォロー中とフォロワーを切り替える', async () => {
    await render('/user/bob/following');
    await screen.findByText('まだ誰もフォローしていません');
    await fireEvent.press(screen.getByRole('tab', { name: 'フォロワー' }));
    expect(screen).toHavePathname('/user/bob/followers');
    expect(await screen.findByText('まだフォロワーがいません')).toBeTruthy();
  });

  it('ユーザーが無ければ、見つからないと出す', async () => {
    await render('/user/nobody/following');
    expect(await screen.findByText('ユーザーが見つかりません')).toBeTruthy();
  });
});
