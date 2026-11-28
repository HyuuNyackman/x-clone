import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import ProfileScreen from '@/app/(tabs)/profile';
import ProfileEditScreen from '@/app/profile-edit';
import ProfileSetupScreen from '@/app/profile-setup';
import { useAuthStore } from '@/features/auth/auth-store';
import type { Post } from '@/features/posts/posts-api';
import {
  useBookmarkedIds,
  useDeletePost,
  useToggleBookmark,
  useToggleLike,
  useToggleRepost,
  useUserPosts,
} from '@/features/posts/use-posts';
import { ProfileFieldError } from '@/features/profile/profile-api';
import { useFollowCounts, useProfile, useSaveProfile } from '@/features/profile/use-profile';
import { confirm } from '@/lib/confirm';

// Supabase にも QueryClient にも繋がないよう、フックを差し替える。
jest.mock('@/features/profile/use-profile', () => ({
  useProfile: jest.fn(),
  useSaveProfile: jest.fn(),
  useSaveAvatar: jest.fn(() => jest.fn()),
  useFollowCounts: jest.fn(),
}));
jest.mock('@/features/posts/use-posts', () => ({
  flattenTimeline: jest.requireActual('@/features/posts/use-posts').flattenTimeline,
  useBookmarkedIds: jest.fn(),
  useDeletePost: jest.fn(),
  useToggleBookmark: jest.fn(),
  useToggleLike: jest.fn(),
  useToggleRepost: jest.fn(),
  useUserPosts: jest.fn(),
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/confirm', () => ({ confirm: jest.fn() }));
jest.mock('@/features/auth/auth-store', () => ({ useAuthStore: jest.fn() }));

const USER_ID = 'a1000000-0000-0000-0000-000000000001';
const save = jest.fn();
const fetchNextPage = jest.fn();
const refetch = jest.fn();
const refetchProfile = jest.fn();
const refetchCounts = jest.fn();
const deletePost = jest.fn();
const toggleBookmark = jest.fn();
const toggleLike = jest.fn();

function makePost(id: string, body: string, createdAt: string): Post {
  return {
    id,
    entryId: id,
    entryCreatedAt: createdAt,
    repostedBy: null,
    authorId: USER_ID,
    body,
    createdAt,
    replyCount: 0,
    likeCount: 0,
    likedByMe: false,
    repostCount: 0,
    repostedByMe: false,
    author: { handle: 'alice', displayName: 'Alice', avatarUrl: null },
    media: [],
    isQuote: false,
    quote: null,
  };
}

// API は新しい順に返す。
const newer = makePost('p2', '新しい投稿', '2026-11-26T00:00:00Z');
const older = makePost('p1', '古い投稿', '2026-11-25T00:00:00Z');

function mockPosts(posts: Post[], extra: Record<string, unknown> = {}) {
  jest.mocked(useUserPosts).mockReturnValue({
    data: { pages: [{ posts, nextCursor: null }], pageParams: [null] },
    isPending: false,
    isError: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage,
    refetch,
    ...extra,
  } as never);
}

const profile = {
  id: USER_ID,
  handle: 'alice',
  displayName: 'Alice',
  avatarUrl: null,
  bio: 'こんにちは',
};

const routes = {
  'profile-setup': ProfileSetupScreen,
  profile: ProfileScreen,
  'profile-edit': ProfileEditScreen,
  home: () => null,
  'post/[id]': () => null,
  'user/[handle]/following': () => null,
  'user/[handle]/followers': () => null,
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSaveProfile).mockReturnValue(save);
  jest
    .mocked(useAuthStore)
    .mockImplementation(((selector: (s: unknown) => unknown) =>
      selector({ session: { user: { id: USER_ID } } })) as never);
  jest
    .mocked(useProfile)
    .mockReturnValue({ data: profile, isError: false, refetch: refetchProfile } as never);
  mockPosts([]);
  jest
    .mocked(useFollowCounts)
    .mockReturnValue({ data: { following: 3, followers: 5 }, refetch: refetchCounts } as never);
  jest.mocked(useToggleLike).mockReturnValue({ mutate: toggleLike } as never);
  jest.mocked(useToggleRepost).mockReturnValue({ mutate: jest.fn(), isError: false } as never);
  jest.mocked(useDeletePost).mockReturnValue({ mutate: deletePost, isError: false } as never);
  jest.mocked(useBookmarkedIds).mockReturnValue({ data: [] } as never);
  jest
    .mocked(useToggleBookmark)
    .mockReturnValue({ mutate: toggleBookmark, isError: false } as never);
});

describe('プロフィール編集画面', () => {
  it('今のプロフィールが入力欄に入っている', async () => {
    await renderRouter(routes, { initialUrl: '/profile-edit' });
    expect(screen.getByLabelText('ハンドル').props.value).toBe('alice');
    expect(screen.getByLabelText('表示名').props.value).toBe('Alice');
    expect(screen.getByLabelText('自己紹介').props.value).toBe('こんにちは');
  });

  it('編集して保存すると、その値で保存が呼ばれ、プロフィールに戻る', async () => {
    save.mockResolvedValue(undefined);
    await renderRouter(routes, { initialUrl: '/profile-edit' });

    await fireEvent.changeText(screen.getByLabelText('表示名'), 'Alice B');
    await fireEvent.changeText(screen.getByLabelText('自己紹介'), 'よろしく');
    await fireEvent.press(screen.getByRole('button', { name: '保存する' }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({
        handle: 'alice',
        displayName: 'Alice B',
        bio: 'よろしく',
      }),
    );
    await waitFor(() => expect(screen).toHavePathname('/profile'));
  });

  it('handle が重複していたら、handle 欄にエラーを出す', async () => {
    save.mockRejectedValue(new ProfileFieldError('handle', 'このハンドルは既に使われています'));
    await renderRouter(routes, { initialUrl: '/profile-edit' });

    await fireEvent.changeText(screen.getByLabelText('ハンドル'), 'bob');
    await fireEvent.press(screen.getByRole('button', { name: '保存する' }));

    expect(await screen.findByText('このハンドルは既に使われています')).toBeOnTheScreen();
    expect(screen).toHavePathname('/profile-edit');
  });

  it('入力が不正なら、保存は呼ばれない', async () => {
    await renderRouter(routes, { initialUrl: '/profile-edit' });

    await fireEvent.changeText(screen.getByLabelText('ハンドル'), 'Bad-Handle');
    await fireEvent.changeText(screen.getByLabelText('表示名'), '');
    await fireEvent.press(screen.getByRole('button', { name: '保存する' }));

    expect(await screen.findByText('表示名を入力してください')).toBeOnTheScreen();
    expect(
      screen.getByText('ハンドルは半角の小文字英数字とアンダースコアで、3〜15文字にしてください'),
    ).toBeOnTheScreen();
    expect(save).not.toHaveBeenCalled();
  });

  it('フォロー数を押すとフォロー中の一覧、フォロワー数を押すとフォロワーの一覧が出る', async () => {
    await renderRouter(routes, { initialUrl: '/profile' });
    await fireEvent.press(screen.getByRole('link', { name: 'フォロー数' }));
    expect(screen).toHavePathname('/user/alice/following');

    await renderRouter(routes, { initialUrl: '/profile' });
    await fireEvent.press(screen.getByRole('link', { name: 'フォロワー数' }));
    expect(screen).toHavePathname('/user/alice/followers');
  });

  it('読み込みに失敗したら、そのメッセージを出す', async () => {
    jest
      .mocked(useProfile)
      .mockReturnValue({ data: undefined, isError: true, error: new Error('読めません') } as never);
    await renderRouter(routes, { initialUrl: '/profile-edit' });
    expect(screen.getByText('読めません')).toBeOnTheScreen();
  });
});

describe('プロフィール画面の自分の投稿', () => {
  it('プロフィール・フォロー数・フォロワー数を出し、編集のボタンで編集画面に移る', async () => {
    await renderRouter(routes, { initialUrl: '/profile' });
    expect(screen.getByText('Alice')).toBeOnTheScreen();
    expect(screen.getByText('@alice')).toBeOnTheScreen();
    expect(screen.getByText('こんにちは')).toBeOnTheScreen();
    expect(screen.getByLabelText('フォロー数')).toHaveTextContent('3 フォロー中');
    expect(screen.getByLabelText('フォロワー数')).toHaveTextContent('5 フォロワー');
    expect(screen.queryByLabelText('ハンドル')).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'プロフィールを編集' }));
    expect(screen).toHavePathname('/profile-edit');
    expect(screen.getByLabelText('ハンドル').props.value).toBe('alice');
  });

  it('読み込みに失敗したら、そのメッセージを出す', async () => {
    jest
      .mocked(useProfile)
      .mockReturnValue({ data: undefined, isError: true, error: new Error('読めません') } as never);
    await renderRouter(routes, { initialUrl: '/profile' });
    expect(screen.getByText('読めません')).toBeOnTheScreen();
  });

  it('投稿が 0 件なら、空の表示を出す', async () => {
    await renderRouter(routes, { initialUrl: '/profile' });
    expect(useUserPosts).toHaveBeenCalledWith(USER_ID);
    expect(screen.getByText('まだ投稿がありません')).toBeOnTheScreen();
  });

  it('投稿を新しい順に出し、末尾で次のページを読む', async () => {
    mockPosts([newer, older], { hasNextPage: true });
    await renderRouter(routes, { initialUrl: '/profile' });

    const bodies = screen.getAllByText(/^(新しい|古い)投稿$/).map((n) => n.props.children);
    expect(bodies.indexOf('新しい投稿')).toBeLessThan(bodies.indexOf('古い投稿'));
    expect(screen.queryByText('まだ投稿がありません')).not.toBeOnTheScreen();

    fireEvent(screen.getByTestId('profile-posts'), 'onEndReached');
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });

  it('次のページが無いか読み込み中なら、次のページを読まない', async () => {
    mockPosts([newer], { hasNextPage: true, isFetchingNextPage: true });
    await renderRouter(routes, { initialUrl: '/profile' });
    fireEvent(screen.getByTestId('profile-posts'), 'onEndReached');
    expect(fetchNextPage).not.toHaveBeenCalled();
  });

  it('自分の投稿のカードに削除とブックマークのボタンが出て、押すと操作が呼ばれる', async () => {
    mockPosts([newer]);
    await renderRouter(routes, { initialUrl: '/profile' });

    await fireEvent.press(screen.getByRole('button', { name: 'ブックマーク' }));
    expect(toggleBookmark).toHaveBeenCalledWith({ postId: 'p2', bookmarked: true });

    await fireEvent.press(screen.getByRole('button', { name: 'いいね' }));
    expect(toggleLike).toHaveBeenCalledWith({ postId: 'p2', liked: true });

    jest.mocked(confirm).mockResolvedValue(true);
    await fireEvent.press(screen.getByRole('button', { name: '投稿を削除' }));
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'この投稿を削除しますか' }),
    );
    await waitFor(() => expect(deletePost).toHaveBeenCalledWith('p2'));
    // 一覧からは useDeletePost が楽観的に外すので、画面からは読み直さない。
    expect(refetch).not.toHaveBeenCalled();
  });

  it('削除の確認で「キャンセル」を選ぶと、消さない', async () => {
    mockPosts([newer]);
    jest.mocked(confirm).mockResolvedValue(false);
    await renderRouter(routes, { initialUrl: '/profile' });
    await fireEvent.press(screen.getByRole('button', { name: '投稿を削除' }));
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(deletePost).not.toHaveBeenCalled();
  });
});

describe('プロフィール初回設定画面', () => {
  const setupProfile = {
    ...profile,
    handle: 'user_a100000000',
    displayName: 'user_a100000000',
    bio: '',
  };

  beforeEach(() => {
    jest.mocked(useProfile).mockReturnValue({ data: setupProfile, isError: false } as never);
  });

  it('handle は空で始まる', async () => {
    await renderRouter(routes, { initialUrl: '/profile-setup' });
    expect(screen.getByLabelText('ハンドル').props.value).toBe('');
  });

  it('設定して保存すると、保存が呼ばれてホームへ移る', async () => {
    save.mockResolvedValue(undefined);
    await renderRouter(routes, { initialUrl: '/profile-setup' });

    await fireEvent.changeText(screen.getByLabelText('ハンドル'), 'alice');
    await fireEvent.changeText(screen.getByLabelText('表示名'), 'Alice');
    await fireEvent.press(screen.getByRole('button', { name: 'はじめる' }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({ handle: 'alice', displayName: 'Alice', bio: '' }),
    );
    await waitFor(() => expect(screen).toHavePathname('/home'));
  });

  it('初期 handle のままでは、保存されない', async () => {
    await renderRouter(routes, { initialUrl: '/profile-setup' });

    await fireEvent.changeText(screen.getByLabelText('ハンドル'), 'user_a100000000');
    await fireEvent.press(screen.getByRole('button', { name: 'はじめる' }));

    expect(await screen.findByText('ハンドルを自分で決めてください')).toBeOnTheScreen();
    expect(save).not.toHaveBeenCalled();
  });

  it('handle が重複していたら、エラーを出して画面に残る', async () => {
    save.mockRejectedValue(new ProfileFieldError('handle', 'このハンドルは既に使われています'));
    await renderRouter(routes, { initialUrl: '/profile-setup' });

    await fireEvent.changeText(screen.getByLabelText('ハンドル'), 'taken_one');
    await fireEvent.press(screen.getByRole('button', { name: 'はじめる' }));

    expect(await screen.findByText('このハンドルは既に使われています')).toBeOnTheScreen();
    expect(screen).toHavePathname('/profile-setup');
  });
});

describe('プロフィール画面の引っぱって更新', () => {
  const refreshing = () =>
    screen.getByTestId('profile-posts').props.refreshControl.props.refreshing as boolean;

  it('引っぱると、プロフィール・フォロー数・投稿の一覧を読み直し、終わるまで読み込み中を出す', async () => {
    let finish!: () => void;
    refetch.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    mockPosts([newer]);
    await renderRouter(routes, { initialUrl: '/profile' });
    expect(refreshing()).toBe(false);

    await act(async () => {
      screen.getByTestId('profile-posts').props.refreshControl.props.onRefresh();
    });
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(refetchProfile).toHaveBeenCalledTimes(1);
    expect(refetchCounts).toHaveBeenCalledTimes(1);
    expect(refreshing()).toBe(true);

    await act(async () => finish());
    expect(refreshing()).toBe(false);
  });
});
