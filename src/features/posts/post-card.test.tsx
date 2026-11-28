import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { PostCard } from '@/features/posts/post-card';
import type { Post } from '@/features/posts/posts-api';
import { confirm } from '@/lib/confirm';
import { colorHex } from '@/theme/tokens';

jest.mock('@/lib/confirm', () => ({ confirm: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
const mockConfirm = jest.mocked(confirm);

const post = (over: Partial<Post> = {}): Post => ({
  id: 'p1',
  entryId: 'p1',
  entryCreatedAt: '2026-11-25T00:00:00Z',
  repostedBy: null,
  authorId: 'u1',
  body: '本文',
  createdAt: '2026-11-25T00:00:00Z',
  replyCount: 0,
  likeCount: 3,
  likedByMe: false,
  repostCount: 0,
  repostedByMe: false,
  author: { handle: 'alice', displayName: 'Alice', avatarUrl: null },
  media: [],
  isQuote: false,
  quote: null,
  ...over,
});

describe('PostCard のアバター', () => {
  it('アバターがあれば画像を、無ければ表示名の頭文字を出す', async () => {
    await render(
      <PostCard
        post={post({ author: { handle: 'alice', displayName: 'Alice', avatarUrl: 'u1/a.jpg' } })}
        canDelete={false}
        onDelete={jest.fn()}
      />,
    );
    expect(screen.getByLabelText('Aliceのアイコン')).toBeTruthy();
    await render(<PostCard post={post()} canDelete={false} onDelete={jest.fn()} />);
    expect(screen.getByText('A')).toBeTruthy();
  });
});

describe('PostCard の返信の数', () => {
  it('アイコンと数を出し、読み上げは「リプライ数」', async () => {
    await render(
      <PostCard post={post({ replyCount: 2 })} canDelete={false} onDelete={jest.fn()} />,
    );
    const reply = screen.getByLabelText('リプライ数');
    expect(within(reply).getByTestId('icon-chatbubble-outline')).toBeTruthy();
    expect(within(reply).getByText('2')).toBeTruthy();
  });
});

describe('PostCard のいいねボタン', () => {
  it('いいね数を出し、押すと「いいねする」で呼ぶ', async () => {
    const onToggleLike = jest.fn();
    await render(
      <PostCard post={post()} canDelete={false} onDelete={jest.fn()} onToggleLike={onToggleLike} />,
    );
    const button = screen.getByRole('button', { name: 'いいね' });
    expect(within(button).getByText('3')).toBeTruthy();
    expect(within(button).getByTestId('icon-heart-outline')).toBeTruthy();
    await fireEvent.press(button);
    expect(onToggleLike).toHaveBeenCalledWith('p1', true);
  });

  it('いいね済みなら、押すと取り消しで呼ぶ', async () => {
    const onToggleLike = jest.fn();
    await render(
      <PostCard
        post={post({ likedByMe: true, likeCount: 4 })}
        canDelete={false}
        onDelete={jest.fn()}
        onToggleLike={onToggleLike}
      />,
    );
    const button = screen.getByRole('button', { name: 'いいねを取り消す' });
    expect(within(button).getByText('4')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'いいねを取り消す' }));
    expect(onToggleLike).toHaveBeenCalledWith('p1', false);
  });

  it('いいねを押して、いいね済みになると、塗りつぶしのアイコンを like の色で出す', async () => {
    const onToggleLike = jest.fn();
    const { rerender } = await render(
      <PostCard post={post()} canDelete={false} onDelete={jest.fn()} onToggleLike={onToggleLike} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'いいね' }));
    expect(onToggleLike).toHaveBeenCalledWith('p1', true);
    await rerender(
      <PostCard
        post={post({ likedByMe: true, likeCount: 4 })}
        canDelete={false}
        onDelete={jest.fn()}
        onToggleLike={onToggleLike}
      />,
    );
    const icon = screen.getByTestId('icon-heart');
    expect(screen.queryByTestId('icon-heart-outline')).toBeNull();
    expect(icon).toHaveStyle({ color: colorHex.light.like });
  });

  it('onToggleLike が無ければ、ボタンを出さない', async () => {
    await render(<PostCard post={post()} canDelete={false} onDelete={jest.fn()} />);
    expect(screen.queryByRole('button', { name: 'いいね' })).toBeNull();
  });
});

describe('PostCard のフォローボタン', () => {
  it('onToggleFollow が無ければ出ない', async () => {
    await render(<PostCard post={post()} canDelete={false} onDelete={jest.fn()} />);
    expect(screen.queryByRole('button', { name: '@alice をフォロー' })).toBeNull();
  });

  it('未フォローなら「フォロー」で、押すと follow=true で呼ぶ', async () => {
    const onToggleFollow = jest.fn();
    await render(
      <PostCard
        post={post()}
        canDelete={false}
        onDelete={jest.fn()}
        onToggleFollow={onToggleFollow}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: '@alice をフォロー' }));
    expect(onToggleFollow).toHaveBeenCalledWith('u1', true);
  });

  it('フォロー中なら「フォロー中」で、押すと follow=false で呼ぶ', async () => {
    const onToggleFollow = jest.fn();
    await render(
      <PostCard
        post={post()}
        canDelete={false}
        onDelete={jest.fn()}
        following
        onToggleFollow={onToggleFollow}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: '@alice のフォローを解除' }));
    expect(onToggleFollow).toHaveBeenCalledWith('u1', false);
  });
});

describe('PostCard のブックマークボタン', () => {
  it('未ブックマークなら、押すと追加で呼ぶ', async () => {
    const onToggleBookmark = jest.fn();
    await render(
      <PostCard
        post={post()}
        canDelete={false}
        onDelete={jest.fn()}
        onToggleBookmark={onToggleBookmark}
      />,
    );
    const button = screen.getByRole('button', { name: 'ブックマーク' });
    expect(within(button).getByTestId('icon-bookmark-outline')).toBeTruthy();
    await fireEvent.press(button);
    expect(onToggleBookmark).toHaveBeenCalledWith('p1', true);
  });

  it('ブックマーク済みなら、押すと解除で呼ぶ', async () => {
    const onToggleBookmark = jest.fn();
    await render(
      <PostCard
        post={post()}
        canDelete={false}
        onDelete={jest.fn()}
        bookmarked
        onToggleBookmark={onToggleBookmark}
      />,
    );
    const button = screen.getByRole('button', { name: 'ブックマークを解除' });
    expect(within(button).getByTestId('icon-bookmark')).toBeTruthy();
    expect(within(button).queryByTestId('icon-bookmark-outline')).toBeNull();
    await fireEvent.press(button);
    expect(onToggleBookmark).toHaveBeenCalledWith('p1', false);
  });

  it('onToggleBookmark がなければボタンを出さない', async () => {
    await render(<PostCard post={post()} canDelete={false} onDelete={jest.fn()} />);
    expect(screen.queryByRole('button', { name: 'ブックマーク' })).toBeNull();
  });
});

describe('PostCard の削除ボタン', () => {
  beforeEach(() => mockConfirm.mockReset());

  it('押すと確認を出し、押しただけでは onDelete を呼ばない', async () => {
    mockConfirm.mockReturnValue(new Promise(() => {}));
    const onDelete = jest.fn();
    await render(<PostCard post={post()} canDelete onDelete={onDelete} />);
    await fireEvent.press(screen.getByRole('button', { name: '投稿を削除' }));
    expect(mockConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'この投稿を削除しますか',
        confirmLabel: '削除',
        destructive: true,
      }),
    );
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('確認で「削除」を選ぶと、onDelete を 1 回呼ぶ', async () => {
    mockConfirm.mockResolvedValue(true);
    const onDelete = jest.fn();
    await render(<PostCard post={post()} canDelete onDelete={onDelete} />);
    await fireEvent.press(screen.getByRole('button', { name: '投稿を削除' }));
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
    expect(onDelete).toHaveBeenCalledWith('p1');
  });

  it('確認で「キャンセル」を選ぶと、onDelete を呼ばない', async () => {
    mockConfirm.mockResolvedValue(false);
    const onDelete = jest.fn();
    await render(<PostCard post={post()} canDelete onDelete={onDelete} />);
    await fireEvent.press(screen.getByRole('button', { name: '投稿を削除' }));
    await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(onDelete).not.toHaveBeenCalled();
  });
});

describe('PostCard のリポスト', () => {
  const renderCard = (over: Partial<Post>, onToggleRepost = jest.fn(), currentUserId = 'me') =>
    render(
      <PostCard
        post={post(over)}
        canDelete={false}
        onDelete={jest.fn()}
        onToggleRepost={onToggleRepost}
        currentUserId={currentUserId}
      />,
    );

  it('数を出し、リポスト済みなら repost の色の表示になる', async () => {
    await renderCard({ repostCount: 2, repostedByMe: true });
    const button = screen.getByRole('button', { name: 'リポストを取り消す' });
    expect(within(button).getByText('2')).toBeTruthy();
    expect(button).toHaveProp('accessibilityState', { selected: true });
    expect(within(button).getByTestId('icon-repeat')).toHaveStyle({ color: colorHex.light.repost });
  });

  it('未リポストなら、メニューは「リポスト」で、選ぶと true で呼ぶ', async () => {
    const onToggleRepost = jest.fn();
    await renderCard({}, onToggleRepost);
    expect(screen.queryByText('リポスト')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'リポストする' }));
    expect(screen.queryByRole('button', { name: 'リポストを取り消す' })).toBeNull();
    await fireEvent.press(screen.getAllByRole('button', { name: 'リポストする' })[1]);
    expect(onToggleRepost).toHaveBeenCalledWith('p1', true);
  });

  it('リポスト済みなら、メニューは「リポストを取り消す」で、選ぶと false で呼ぶ', async () => {
    const onToggleRepost = jest.fn();
    await renderCard({ repostedByMe: true, repostCount: 1 }, onToggleRepost);
    await fireEvent.press(screen.getByRole('button', { name: 'リポストを取り消す' }));
    await fireEvent.press(screen.getAllByRole('button', { name: 'リポストを取り消す' })[1]);
    expect(onToggleRepost).toHaveBeenCalledWith('p1', false);
  });

  it('キャンセルでは呼ばない', async () => {
    const onToggleRepost = jest.fn();
    await renderCard({}, onToggleRepost);
    await fireEvent.press(screen.getByRole('button', { name: 'リポストする' }));
    await fireEvent.press(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onToggleRepost).not.toHaveBeenCalled();
  });

  it('onToggleRepost が無ければ、ボタンを出さない', async () => {
    await render(<PostCard post={post()} canDelete={false} onDelete={jest.fn()} />);
    expect(screen.queryByRole('button', { name: 'リポストする' })).toBeNull();
  });

  it('見出し: ○○ さんがリポスト / あなたがリポスト', async () => {
    const repostedBy = { id: 'u9', handle: 'bob', displayName: 'Bob' };
    await renderCard({ repostedBy });
    expect(screen.getByText('Bob さんがリポスト')).toBeTruthy();
    await renderCard({ repostedBy: { ...repostedBy, id: 'me' } });
    expect(screen.getByText('あなたがリポスト')).toBeTruthy();
  });

  it('リポストでなければ、見出しを出さない', async () => {
    await renderCard({});
    expect(screen.queryByText(/がリポスト/)).toBeNull();
  });
});

describe('PostCard の引用', () => {
  const quoted = {
    id: 'q1',
    authorId: 'u3',
    body: '元の本文',
    createdAt: '2026-11-24T00:00:00Z',
    author: { handle: 'carol', displayName: 'Carol', avatarUrl: null },
    media: [],
    isQuote: false,
  };
  const renderCard = (over: Partial<Post>, onPress?: (id: string) => void) =>
    render(
      <PostCard
        post={post(over)}
        canDelete={false}
        onDelete={jest.fn()}
        onToggleRepost={jest.fn()}
        onPress={onPress}
      />,
    );

  beforeEach(() => jest.mocked(router.push).mockClear());

  it('リポストのメニューの「引用」で、投稿画面を quote 付きで開く', async () => {
    await renderCard({});
    await fireEvent.press(screen.getByRole('button', { name: 'リポストする' }));
    await fireEvent.press(screen.getByRole('button', { name: '引用する' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/compose', params: { quote: 'p1' } });
  });

  it('リポスト済みのメニューにも「引用」がある', async () => {
    await renderCard({ repostedByMe: true, repostCount: 1 });
    await fireEvent.press(screen.getByRole('button', { name: 'リポストを取り消す' }));
    expect(screen.getByRole('button', { name: '引用する' })).toBeTruthy();
  });

  it('引用の投稿は、元の投稿を埋め込んで出し、押すと元の投稿の詳細へ移る', async () => {
    const onPress = jest.fn();
    await renderCard({ isQuote: true, quote: quoted }, onPress);
    expect(screen.getByText('元の本文')).toBeTruthy();
    expect(screen.getByText(/Carol/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: '引用元の投稿を開く' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/post/[id]', params: { id: 'q1' } });
    // カード自体 (引用の投稿) は開かない。
    expect(onPress).not.toHaveBeenCalled();
  });

  it('元の投稿も引用なら、中の引用は「引用を含む投稿」とだけ出す', async () => {
    await renderCard({ isQuote: true, quote: { ...quoted, isQuote: true } });
    expect(screen.getByText('引用を含む投稿')).toBeTruthy();
  });

  it('元の投稿が消えた引用は、「元の投稿は削除されました」と出し、押せない', async () => {
    await renderCard({ isQuote: true, quote: { deleted: true } });
    expect(screen.getByText('元の投稿は削除されました')).toBeTruthy();
    expect(screen.queryByRole('link', { name: '引用元の投稿を開く' })).toBeNull();
  });

  it('引用でなければ、埋め込みを出さない', async () => {
    await renderCard({});
    expect(screen.queryByLabelText(/引用元の投稿/)).toBeNull();
  });
});
