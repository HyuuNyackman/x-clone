import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import ComposeScreen from '@/app/compose';
import type { Post } from '@/features/posts/posts-api';
import { useCreatePost, usePost } from '@/features/posts/use-posts';

jest.mock('@/features/posts/use-posts', () => ({
  ...jest.requireActual('@/features/posts/use-posts'),
  useCreatePost: jest.fn(),
  usePost: jest.fn(),
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const mutateAsync = jest.fn();
const routes = { compose: ComposeScreen, home: () => null };

// 引用先の投稿 (q1)。
const quoted: Post = {
  id: 'q1',
  entryId: 'q1',
  entryCreatedAt: '2026-11-24T00:00:00Z',
  repostedBy: null,
  authorId: 'u3',
  body: '元の本文',
  createdAt: '2026-11-24T00:00:00Z',
  replyCount: 0,
  likeCount: 0,
  likedByMe: false,
  repostCount: 0,
  repostedByMe: false,
  author: { handle: 'carol', displayName: 'Carol', avatarUrl: null },
  media: [],
  isQuote: false,
  quote: null,
};

// usePost の戻り値 (引用でなければ読まない = 何もない状態)。
const postResult = (over: Record<string, unknown> = {}) =>
  ({ data: undefined, isSuccess: false, isError: false, isPending: true, ...over }) as never;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useCreatePost).mockReturnValue({ mutateAsync, isPending: false } as never);
  jest.mocked(usePost).mockReturnValue(postResult());
});

describe('投稿作成画面', () => {
  it('入力した文字数に合わせて、残り文字数が変わる', async () => {
    await renderRouter(routes, { initialUrl: '/compose' });
    expect(screen.getByLabelText('残り文字数')).toHaveTextContent('280');
    await fireEvent.changeText(screen.getByLabelText('本文'), 'あいう');
    expect(screen.getByLabelText('残り文字数')).toHaveTextContent('277');
  });

  it('本文が空のあいだは、投稿できない', async () => {
    await renderRouter(routes, { initialUrl: '/compose' });
    await fireEvent.press(screen.getByRole('button', { name: '投稿する' }));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('280文字を超えると、投稿できない', async () => {
    await renderRouter(routes, { initialUrl: '/compose' });
    await fireEvent.changeText(screen.getByLabelText('本文'), 'a'.repeat(281));
    expect(screen.getByLabelText('残り文字数')).toHaveTextContent('-1');
    await fireEvent.press(screen.getByRole('button', { name: '投稿する' }));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('本文を入れて投稿すると、その本文で投稿が呼ばれる', async () => {
    mutateAsync.mockResolvedValue(undefined);
    await renderRouter(routes, { initialUrl: '/compose' });
    await fireEvent.changeText(screen.getByLabelText('本文'), 'こんにちは');
    await fireEvent.press(screen.getByRole('button', { name: '投稿する' }));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ body: 'こんにちは', images: [] }),
    );
  });

  it('投稿に失敗すると、エラーが出る', async () => {
    mutateAsync.mockRejectedValue(new Error('投稿できませんでした: boom'));
    await renderRouter(routes, { initialUrl: '/compose' });
    await fireEvent.changeText(screen.getByLabelText('本文'), 'x');
    await fireEvent.press(screen.getByRole('button', { name: '投稿する' }));
    expect(await screen.findByText('投稿できませんでした: boom')).toBeTruthy();
  });
});

describe('投稿作成画面 (引用)', () => {
  it('quote があれば、元の投稿を埋め込んで出す', async () => {
    jest.mocked(usePost).mockReturnValue(postResult({ data: quoted, isSuccess: true }));
    await renderRouter(routes, { initialUrl: '/compose?quote=q1' });
    expect(usePost).toHaveBeenCalledWith('q1');
    expect(screen.getByText('引用して投稿')).toBeTruthy();
    expect(screen.getByText('元の本文')).toBeTruthy();
  });

  it('引用でなければ、元の投稿を読まない', async () => {
    await renderRouter(routes, { initialUrl: '/compose' });
    expect(usePost).toHaveBeenCalledWith(undefined);
    expect(screen.getByText('新しい投稿')).toBeTruthy();
  });

  it('本文が空なら、引用でも投稿できない', async () => {
    jest.mocked(usePost).mockReturnValue(postResult({ data: quoted, isSuccess: true }));
    await renderRouter(routes, { initialUrl: '/compose?quote=q1' });
    await fireEvent.press(screen.getByRole('button', { name: '投稿する' }));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('送信で quoteOf を渡す', async () => {
    mutateAsync.mockResolvedValue(undefined);
    jest.mocked(usePost).mockReturnValue(postResult({ data: quoted, isSuccess: true }));
    await renderRouter(routes, { initialUrl: '/compose?quote=q1' });
    await fireEvent.changeText(screen.getByLabelText('本文'), 'いいね');
    await fireEvent.press(screen.getByRole('button', { name: '投稿する' }));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ body: 'いいね', images: [], quoteOf: 'q1' }),
    );
  });

  it('元の投稿が消えていると、「元の投稿は削除されました」と出し、送信できない', async () => {
    jest.mocked(usePost).mockReturnValue(postResult({ data: null, isSuccess: true }));
    await renderRouter(routes, { initialUrl: '/compose?quote=q1' });
    expect(screen.getByText('元の投稿は削除されました')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('本文'), 'x');
    await fireEvent.press(screen.getByRole('button', { name: '投稿する' }));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('元の投稿を読み込むまでは、送信できない', async () => {
    await renderRouter(routes, { initialUrl: '/compose?quote=q1' });
    expect(screen.getByText('元の投稿を読み込み中…')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('本文'), 'x');
    await fireEvent.press(screen.getByRole('button', { name: '投稿する' }));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('送信の時点で元が消えていたら、そのエラーを出す', async () => {
    mutateAsync.mockRejectedValue(new Error('元の投稿は削除されました'));
    jest.mocked(usePost).mockReturnValue(postResult({ data: quoted, isSuccess: true }));
    await renderRouter(routes, { initialUrl: '/compose?quote=q1' });
    await fireEvent.changeText(screen.getByLabelText('本文'), 'x');
    await fireEvent.press(screen.getByRole('button', { name: '投稿する' }));
    expect(await screen.findByText('元の投稿は削除されました')).toBeTruthy();
  });
});
