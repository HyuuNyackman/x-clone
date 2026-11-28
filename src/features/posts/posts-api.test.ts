import {
  addBookmark,
  createPost,
  deletePost,
  fetchBookmarkedIds,
  fetchBookmarkedPosts,
  fetchFollowingIds,
  fetchPost,
  followUser,
  fetchRepliesPage,
  fetchUserPostsPage,
  fetchTimelinePage,
  likePost,
  toPage,
  type Post,
  removeBookmark,
  repostPost,
  unfollowUser,
  unrepostPost,
  unlikePost,
} from '@/features/posts/posts-api';
import { removeImages, uploadImage } from '@/features/media/media-api';
import { supabase } from '@/lib/supabase';

jest.mock('@/features/media/media-api', () => ({
  uploadImage: jest.fn(),
  removeImages: jest.fn(),
}));
jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));

const from = jest.mocked(supabase.from);

const row = {
  id: 'p1',
  author_id: 'u1',
  body: 'hello',
  created_at: '2026-11-24T00:00:00Z',
  reply_count: 0,
  like_count: 0,
  repost_count: 0,
  likes: [],
  my_repost: [],
  profiles: { handle: 'alice', display_name: 'Alice', avatar_url: null },
  quoted: null,
};

function chain(result: unknown) {
  const node: Record<string, jest.Mock> = {};
  for (const name of ['select', 'insert', 'delete', 'is', 'order', 'eq', 'or']) {
    node[name] = jest.fn(() => node);
  }
  node.limit = jest.fn().mockResolvedValue(result);
  node.single = jest.fn().mockResolvedValue(result);
  // delete().eq() は await される
  node.eq = jest.fn().mockResolvedValue(result);
  from.mockReturnValue(node as never);
  return node;
}

beforeEach(() => jest.clearAllMocks());

const rpc = jest.mocked(supabase.rpc);

// post_media の取得 (from('post_media').select().in()) を差し替える。
function mediaRows(rows: unknown[]) {
  const node: Record<string, jest.Mock> = {
    select: jest.fn(() => node),
    in: jest.fn().mockResolvedValue({ data: rows, error: null }),
  };
  from.mockReturnValue(node as never);
  return node;
}

// RPC のエントリの行 (普通の投稿: entry は投稿そのもの)。
const rpcRow = (n: number) => ({
  entry_id: `p${n}`,
  entry_created_at: `2026-11-24T00:00:0${n}Z`,
  reposted_by_id: null,
  reposted_by_handle: null,
  reposted_by_display_name: null,
  id: `p${n}`,
  author_id: 'u1',
  body: `body ${n}`,
  reply_to: null,
  quote_of: null,
  is_quote: false,
  created_at: `2026-11-24T00:00:0${n}Z`,
  handle: 'alice',
  display_name: 'Alice',
  avatar_url: null,
  reply_count: 3,
  like_count: 5,
  liked_by_me: true,
  repost_count: 0,
  reposted_by_me: false,
  quoted_author_id: null,
  quoted_handle: null,
  quoted_display_name: null,
  quoted_avatar_url: null,
  quoted_body: null,
  quoted_created_at: null,
  quoted_is_quote: null,
});

// bob (u2) が p1 を、元の投稿より後の時刻にリポストしたエントリ。p1 は q1 を引用している。
const repostRow = {
  ...rpcRow(1),
  entry_id: 'r1',
  entry_created_at: '2026-11-24T00:00:09Z',
  reposted_by_id: 'u2',
  reposted_by_handle: 'bob',
  reposted_by_display_name: 'Bob',
  repost_count: 2,
  reposted_by_me: true,
  quote_of: 'q1',
  is_quote: true,
  quoted_author_id: 'u3',
  quoted_handle: 'carol',
  quoted_display_name: 'Carol',
  quoted_avatar_url: 'u3/a.jpg',
  quoted_body: '引用先',
  quoted_created_at: '2026-11-23T00:00:00Z',
  quoted_is_quote: false,
};

describe('fetchTimelinePage', () => {
  it('RPC をカーソル付きで呼び、アプリ用の形に変換する', async () => {
    rpc.mockResolvedValue({ data: [rpcRow(2)], error: null } as never);
    mediaRows([
      { post_id: 'p2', storage_key: 'u1/b.jpg', width: 10, height: 20, sort_order: 1 },
      { post_id: 'p2', storage_key: 'u1/a.jpg', width: 30, height: 40, sort_order: 0 },
    ]);
    const page = await fetchTimelinePage({ createdAt: 'c', id: 'i' }, 2);
    expect(rpc).toHaveBeenCalledWith('get_timeline', {
      p_before_created_at: 'c',
      p_before_id: 'i',
      p_limit: 2,
      p_following_only: false,
    });
    expect(page.posts[0]).toEqual({
      id: 'p2',
      entryId: 'p2',
      entryCreatedAt: '2026-11-24T00:00:02Z',
      repostedBy: null,
      authorId: 'u1',
      body: 'body 2',
      createdAt: '2026-11-24T00:00:02Z',
      replyCount: 3,
      likeCount: 5,
      likedByMe: true,
      repostCount: 0,
      repostedByMe: false,
      author: { handle: 'alice', displayName: 'Alice', avatarUrl: null },
      // 表示順 (sort_order) に並ぶ
      media: [
        { storageKey: 'u1/a.jpg', width: 30, height: 40 },
        { storageKey: 'u1/b.jpg', width: 10, height: 20 },
      ],
      isQuote: false,
      quote: null,
    });
    // 件数が limit に満たないので、続きはない
    expect(page.nextCursor).toBeNull();
  });

  it('リポストのエントリは、表示する投稿を元の投稿にし、見出しと引用先を付ける', async () => {
    rpc.mockResolvedValue({ data: [repostRow], error: null } as never);
    const media = mediaRows([
      { post_id: 'q1', storage_key: 'u3/q.jpg', width: 1, height: 2, sort_order: 0 },
    ]);
    const page = await fetchTimelinePage(null, 20, true);
    // 引用先の画像も同じ 1 回で読む。
    expect(media.in).toHaveBeenCalledWith('post_id', ['p1', 'q1']);
    expect(page.posts[0]).toEqual({
      id: 'p1',
      entryId: 'r1',
      entryCreatedAt: '2026-11-24T00:00:09Z',
      repostedBy: { id: 'u2', handle: 'bob', displayName: 'Bob' },
      authorId: 'u1',
      body: 'body 1',
      createdAt: '2026-11-24T00:00:01Z',
      replyCount: 3,
      likeCount: 5,
      likedByMe: true,
      repostCount: 2,
      repostedByMe: true,
      author: { handle: 'alice', displayName: 'Alice', avatarUrl: null },
      media: [],
      isQuote: true,
      quote: {
        id: 'q1',
        authorId: 'u3',
        body: '引用先',
        createdAt: '2026-11-23T00:00:00Z',
        author: { handle: 'carol', displayName: 'Carol', avatarUrl: 'u3/a.jpg' },
        media: [{ storageKey: 'u3/q.jpg', width: 1, height: 2 }],
        isQuote: false,
      },
    });
  });

  it('引用の行は、引用でない: null / 元が消えた: { deleted: true } / ある: 中身 に変換する', async () => {
    const deleted = { ...rpcRow(3), is_quote: true };
    const nested = { ...repostRow, entry_id: 'p4', reposted_by_id: null, quoted_is_quote: true };
    rpc.mockResolvedValue({ data: [rpcRow(2), deleted, nested], error: null } as never);
    const media = mediaRows([]);
    const page = await fetchTimelinePage(null);
    expect(page.posts[0]).toMatchObject({ isQuote: false, quote: null });
    expect(page.posts[1]).toMatchObject({ isQuote: true, quote: { deleted: true } });
    // 引用先もまた引用なら、埋め込みの isQuote が立つ (「引用を含む投稿」と出す)。
    expect(page.posts[2].quote).toMatchObject({ id: 'q1', isQuote: true });
    // 消えた引用先の画像は読まない。
    expect(media.in).toHaveBeenCalledWith('post_id', ['p2', 'p3', 'p1', 'q1']);
  });

  it('limit 件そろったら、最後のエントリの (entry_created_at, entry_id) を次のカーソルにする', async () => {
    rpc.mockResolvedValue({ data: [rpcRow(2), repostRow], error: null } as never);
    mediaRows([]);
    const page = await fetchTimelinePage(null, 2, true);
    // 表示する投稿 (p1, 00:00:01) ではなく、リポストのエントリ (r1, 00:00:09)。
    expect(page.nextCursor).toEqual({ createdAt: '2026-11-24T00:00:09Z', id: 'r1' });
  });

  it('limit 件そろったら、最後の投稿を次のカーソルにする', async () => {
    rpc.mockResolvedValue({ data: [rpcRow(2), rpcRow(1)], error: null } as never);
    mediaRows([]);
    const page = await fetchTimelinePage(null, 2);
    expect(rpc).toHaveBeenCalledWith('get_timeline', {
      p_before_created_at: undefined,
      p_before_id: undefined,
      p_limit: 2,
      p_following_only: false,
    });
    expect(page.nextCursor).toEqual({ createdAt: '2026-11-24T00:00:01Z', id: 'p1' });
  });

  it('followingOnly なら、p_following_only を true で呼ぶ', async () => {
    rpc.mockResolvedValue({ data: [], error: null } as never);
    await fetchTimelinePage(null, 2, true);
    expect(rpc).toHaveBeenCalledWith('get_timeline', {
      p_before_created_at: undefined,
      p_before_id: undefined,
      p_limit: 2,
      p_following_only: true,
    });
  });

  it('失敗すると Error になる', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } } as never);
    await expect(fetchTimelinePage(null)).rejects.toThrow(
      'タイムラインを読み込めませんでした: boom',
    );
  });
});

describe('createPost', () => {
  it('author_id と本文を insert する', async () => {
    const node = chain({ data: row, error: null });
    await createPost('u1', 'hello');
    expect(node.insert).toHaveBeenCalledWith({ author_id: 'u1', body: 'hello' });
  });

  it('失敗すると Error になる', async () => {
    chain({ data: null, error: { message: 'denied' } });
    await expect(createPost('u1', 'x')).rejects.toThrow('投稿できませんでした: denied');
  });
});

describe('createPost (画像付き)', () => {
  const image = { uri: 'file:///a.jpg', width: 800, height: 600, bytes: 1000 };

  it('画像をアップロードし、キーを post_media に順番つきで保存する', async () => {
    jest.mocked(uploadImage).mockResolvedValueOnce('u1/k0.jpg').mockResolvedValueOnce('u1/k1.jpg');
    const posts = chain({ data: row, error: null });
    const media = { insert: jest.fn().mockResolvedValue({ error: null }) };
    from.mockReturnValueOnce(posts as never).mockReturnValueOnce(media as never);

    const post = await createPost('u1', 'hi', undefined, [image, image]);

    expect(uploadImage).toHaveBeenCalledWith('post-media', 'u1', image);
    expect(media.insert).toHaveBeenCalledWith([
      { post_id: 'p1', storage_key: 'u1/k0.jpg', width: 800, height: 600, sort_order: 0 },
      { post_id: 'p1', storage_key: 'u1/k1.jpg', width: 800, height: 600, sort_order: 1 },
    ]);
    expect(post.media).toHaveLength(2);
  });

  it('post_media の保存に失敗したら、投稿と画像を片付ける', async () => {
    jest.mocked(uploadImage).mockResolvedValueOnce('u1/k0.jpg');
    const posts = chain({ data: row, error: null });
    const media = { insert: jest.fn().mockResolvedValue({ error: { message: 'denied' } }) };
    const cleanup: Record<string, jest.Mock> = {
      delete: jest.fn(() => cleanup),
      eq: jest.fn().mockResolvedValue({ error: null }),
    };
    from
      .mockReturnValueOnce(posts as never)
      .mockReturnValueOnce(media as never)
      .mockReturnValueOnce(cleanup as never);

    await expect(createPost('u1', 'hi', undefined, [image])).rejects.toThrow(
      '画像を保存できませんでした: denied',
    );
    expect(cleanup.eq).toHaveBeenCalledWith('id', 'p1');
    expect(removeImages).toHaveBeenCalledWith('post-media', ['u1/k0.jpg']);
  });
});

describe('createPost (リプライ)', () => {
  it('replyTo があれば reply_to を付けて insert する', async () => {
    const node = chain({ data: row, error: null });
    await createPost('u1', 'hi', { replyTo: 'p0' });
    expect(node.insert).toHaveBeenCalledWith({ author_id: 'u1', body: 'hi', reply_to: 'p0' });
  });
});

describe('createPost (引用)', () => {
  it('quoteOf があれば quote_of を付けて insert する (reply_to は送らない)', async () => {
    const node = chain({ data: { ...row, is_quote: true }, error: null });
    await createPost('u1', 'hi', { quoteOf: 'q1' });
    expect(node.insert).toHaveBeenCalledWith({ author_id: 'u1', body: 'hi', quote_of: 'q1' });
  });

  it('replyTo と quoteOf を同時に渡すと、送らずに Error になる', async () => {
    const node = chain({ data: row, error: null });
    await expect(createPost('u1', 'hi', { replyTo: 'p0', quoteOf: 'q1' })).rejects.toThrow(
      'リプライと引用は同時にできません',
    );
    expect(node.insert).not.toHaveBeenCalled();
  });

  it('送信の時点で元の投稿が消えていたら (23503)、「元の投稿は削除されました」にする', async () => {
    chain({ data: null, error: { code: '23503', message: 'fk' } });
    await expect(createPost('u1', 'hi', { quoteOf: 'q1' })).rejects.toThrow(
      '元の投稿は削除されました',
    );
  });
});

describe('fetchPost', () => {
  it('id で 1 件読み、リプライ数を含めて変換する', async () => {
    const node = chain({ data: { ...row, reply_count: 2 }, error: null });
    node.maybeSingle = jest
      .fn()
      .mockResolvedValue({ data: { ...row, reply_count: 2 }, error: null });
    node.eq = jest.fn(() => node);
    const post = await fetchPost('p1');
    expect(node.eq).toHaveBeenCalledWith('id', 'p1');
    expect(post?.replyCount).toBe(2);
  });

  it('リポスト行の id なら、元の投稿を読み直して返す', async () => {
    const node = chain({});
    node.eq = jest.fn(() => node);
    node.maybeSingle = jest
      .fn()
      .mockResolvedValueOnce({ data: { ...row, id: 'r1', repost_of: 'p1' }, error: null })
      .mockResolvedValueOnce({ data: row, error: null });
    const post = await fetchPost('r1', 'me');
    expect(node.eq).toHaveBeenCalledWith('id', 'p1');
    expect(post?.id).toBe('p1');
  });

  it('エントリは投稿そのもの。自分のリポスト・いいねと引用先を、自分の行だけに絞って読む', async () => {
    const data = {
      ...row,
      repost_count: 4,
      likes: [{ user_id: 'me' }],
      my_repost: [{ id: 'r9' }],
      quoted: {
        id: 'q1',
        author_id: 'u3',
        body: '引用先',
        created_at: '2026-11-23T00:00:00Z',
        profiles: { handle: 'carol', display_name: 'Carol', avatar_url: null },
        post_media: [{ storage_key: 'u3/q.jpg', width: 1, height: 2, sort_order: 0 }],
      },
    };
    const node = chain({ data, error: null });
    node.maybeSingle = jest.fn().mockResolvedValue({ data, error: null });
    node.eq = jest.fn(() => node);
    const post = await fetchPost('p1', 'me');
    expect(node.eq).toHaveBeenCalledWith('likes.user_id', 'me');
    expect(node.eq).toHaveBeenCalledWith('my_repost.author_id', 'me');
    expect(post).toMatchObject({
      id: 'p1',
      entryId: 'p1',
      entryCreatedAt: row.created_at,
      repostedBy: null,
      repostCount: 4,
      repostedByMe: true,
      likedByMe: true,
      quote: {
        id: 'q1',
        authorId: 'u3',
        body: '引用先',
        createdAt: '2026-11-23T00:00:00Z',
        author: { handle: 'carol', displayName: 'Carol', avatarUrl: null },
        media: [{ storageKey: 'u3/q.jpg', width: 1, height: 2 }],
      },
    });
  });

  it('引用先が消えた引用 (is_quote で quoted が null) は { deleted: true }、引用でなければ null', async () => {
    for (const [data, expected] of [
      [
        { ...row, is_quote: true, quoted: null },
        { isQuote: true, quote: { deleted: true } },
      ],
      [
        { ...row, is_quote: false, quoted: null },
        { isQuote: false, quote: null },
      ],
    ] as const) {
      const node = chain({ data, error: null });
      node.maybeSingle = jest.fn().mockResolvedValue({ data, error: null });
      node.eq = jest.fn(() => node);
      expect(await fetchPost('p1', 'me')).toMatchObject(expected);
    }
  });

  it('引用先は列名 (quote_of) で埋め込む (posts の自己参照の FK が 3 本あり、FK 名だと曖昧になる)', async () => {
    const node = chain({ data: row, error: null });
    node.maybeSingle = jest.fn().mockResolvedValue({ data: row, error: null });
    node.eq = jest.fn(() => node);
    await fetchPost('p1', 'me');
    const columns = node.select.mock.calls[0][0] as string;
    expect(columns).toContain('quoted:quote_of(');
    expect(columns).not.toContain('posts_quote_of_fkey');
  });

  it('無ければ null', async () => {
    const node = chain({ data: null, error: null });
    node.maybeSingle = jest.fn().mockResolvedValue({ data: null, error: null });
    node.eq = jest.fn(() => node);
    expect(await fetchPost('x')).toBeNull();
  });

  it('失敗すると Error になる', async () => {
    const node = chain({});
    node.maybeSingle = jest.fn().mockResolvedValue({ data: null, error: { message: 'boom' } });
    node.eq = jest.fn(() => node);
    await expect(fetchPost('x')).rejects.toThrow('投稿を読み込めませんでした: boom');
  });
});

describe('fetchRepliesPage', () => {
  it('reply_to で絞り、古い順に読む。カーソルが無ければ or は付けない', async () => {
    const node = chain({ data: [row], error: null });
    node.eq = jest.fn(() => node);
    const page = await fetchRepliesPage('p0', null);
    expect(node.eq).toHaveBeenCalledWith('reply_to', 'p0');
    expect(node.order).toHaveBeenCalledWith('created_at', { ascending: true });
    expect(node.or).not.toHaveBeenCalled();
    expect(page.posts).toHaveLength(1);
    expect(page.nextCursor).toBeNull();
  });

  it('カーソルより後ろだけを読み、limit 件そろったら次のカーソルを返す', async () => {
    const node = chain({ data: [row], error: null });
    node.eq = jest.fn(() => node);
    const page = await fetchRepliesPage('p0', { createdAt: 'c', id: 'i' }, undefined, 1);
    expect(node.or).toHaveBeenCalledWith('created_at.gt."c",and(created_at.eq."c",id.gt.i)');
    expect(node.limit).toHaveBeenCalledWith(1);
    expect(page.nextCursor).toEqual({ createdAt: row.created_at, id: 'p1' });
  });

  it('失敗すると Error になる', async () => {
    const node = chain({ data: null, error: { message: 'boom' } });
    node.eq = jest.fn(() => node);
    await expect(fetchRepliesPage('p0', null)).rejects.toThrow(
      'リプライを読み込めませんでした: boom',
    );
  });
});

describe('fetchUserPostsPage', () => {
  it('get_user_posts をカーソル付きで呼び、エントリを変換する', async () => {
    rpc.mockResolvedValue({ data: [repostRow], error: null } as never);
    mediaRows([]);
    const page = await fetchUserPostsPage('u2', { createdAt: 'c', id: 'i' }, 1);
    expect(rpc).toHaveBeenCalledWith('get_user_posts', {
      p_author_id: 'u2',
      p_before_created_at: 'c',
      p_before_id: 'i',
      p_limit: 1,
    });
    expect(page.posts[0]).toMatchObject({ id: 'p1', entryId: 'r1', repostedBy: { id: 'u2' } });
    expect(page.nextCursor).toEqual({ createdAt: '2026-11-24T00:00:09Z', id: 'r1' });
  });

  it('件数が limit に満たなければ、続きはない', async () => {
    rpc.mockResolvedValue({ data: [], error: null } as never);
    const page = await fetchUserPostsPage('u1', null);
    expect(rpc).toHaveBeenCalledWith('get_user_posts', {
      p_author_id: 'u1',
      p_before_created_at: undefined,
      p_before_id: undefined,
      p_limit: 20,
    });
    expect(page).toEqual({ posts: [], nextCursor: null });
  });

  it('失敗すると Error になる', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } } as never);
    await expect(fetchUserPostsPage('u1', null)).rejects.toThrow(
      '投稿を読み込めませんでした: boom',
    );
  });
});

describe('toPage', () => {
  const entry = (entryId: string, entryCreatedAt: string, id = 'p1'): Post => ({
    id,
    entryId,
    entryCreatedAt,
    repostedBy: null,
    authorId: 'u1',
    body: '',
    createdAt: '2026-11-24T00:00:00Z',
    replyCount: 0,
    likeCount: 0,
    likedByMe: false,
    repostCount: 0,
    repostedByMe: false,
    author: { handle: '', displayName: '', avatarUrl: null },
    media: [],
    isQuote: false,
    quote: null,
  });

  it('カーソルは最後のエントリの entryCreatedAt と entryId', () => {
    const page = toPage([entry('a', 't2'), entry('r1', 't1')], 2);
    expect(page.nextCursor).toEqual({ createdAt: 't1', id: 'r1' });
  });

  it('件数が limit に満たなければ null', () => {
    expect(toPage([entry('a', 't2')], 2).nextCursor).toBeNull();
  });
});

describe('deletePost', () => {
  it('id を指定して delete する', async () => {
    const node = chain({ error: null });
    await deletePost('p1');
    expect(node.eq).toHaveBeenCalledWith('id', 'p1');
  });

  it('失敗すると Error になる', async () => {
    chain({ error: { message: 'denied' } });
    await expect(deletePost('p1')).rejects.toThrow('投稿を削除できませんでした: denied');
  });
});

describe('likePost', () => {
  it('likes に insert する', async () => {
    const node = chain({ error: null });
    node.insert = jest.fn().mockResolvedValue({ error: null });
    await likePost('u1', 'p1');
    expect(from).toHaveBeenCalledWith('likes');
    expect(node.insert).toHaveBeenCalledWith({ user_id: 'u1', post_id: 'p1' });
  });

  it('すでにいいね済み (23505) は成功として扱う', async () => {
    const node = chain({});
    node.insert = jest.fn().mockResolvedValue({ error: { code: '23505', message: 'dup' } });
    await expect(likePost('u1', 'p1')).resolves.toBeUndefined();
  });

  it('それ以外の失敗は Error になる', async () => {
    const node = chain({});
    node.insert = jest.fn().mockResolvedValue({ error: { code: '42501', message: 'denied' } });
    await expect(likePost('u1', 'p1')).rejects.toThrow('いいねできませんでした: denied');
  });
});

describe('unlikePost', () => {
  it('自分の行だけを delete する', async () => {
    const node = chain({ error: null });
    node.eq = jest.fn().mockReturnValueOnce(node).mockResolvedValueOnce({ error: null });
    await unlikePost('u1', 'p1');
    expect(node.eq).toHaveBeenNthCalledWith(1, 'user_id', 'u1');
    expect(node.eq).toHaveBeenNthCalledWith(2, 'post_id', 'p1');
  });

  it('失敗すると Error になる', async () => {
    const node = chain({});
    node.eq = jest
      .fn()
      .mockReturnValueOnce(node)
      .mockResolvedValueOnce({ error: { message: 'x' } });
    await expect(unlikePost('u1', 'p1')).rejects.toThrow('いいねを取り消せませんでした: x');
  });
});

describe('フォロー', () => {
  it('fetchFollowingIds は followee_id の配列を返す', async () => {
    const node = chain({});
    node.eq = jest.fn(() => node);
    node.in = jest.fn().mockResolvedValue({
      data: [{ followee_id: 'u2' }, { followee_id: 'u3' }],
      error: null,
    });
    await expect(fetchFollowingIds('u1', ['u2', 'u3', 'u4'])).resolves.toEqual(['u2', 'u3']);
    expect(from).toHaveBeenCalledWith('follows');
    expect(node.eq).toHaveBeenCalledWith('follower_id', 'u1');
    expect(node.in).toHaveBeenCalledWith('followee_id', ['u2', 'u3', 'u4']);
  });

  it('fetchFollowingIds は投稿者が 0 人なら問い合わせない', async () => {
    await expect(fetchFollowingIds('u1', [])).resolves.toEqual([]);
    expect(from).not.toHaveBeenCalled();
  });

  it('followUser は insert する。重複 (23505) は成功として扱う', async () => {
    const node = chain({});
    node.insert = jest.fn().mockResolvedValue({ error: { code: '23505', message: 'dup' } });
    await expect(followUser('u1', 'u2')).resolves.toBeUndefined();
    expect(node.insert).toHaveBeenCalledWith({ follower_id: 'u1', followee_id: 'u2' });
  });

  it('followUser はそれ以外のエラーで Error になる', async () => {
    const node = chain({});
    node.insert = jest.fn().mockResolvedValue({ error: { code: '42501', message: 'nope' } });
    await expect(followUser('u1', 'u2')).rejects.toThrow('フォローできませんでした: nope');
  });

  it('unfollowUser は自分と相手で絞って delete する', async () => {
    const node = chain({});
    node.eq = jest.fn().mockReturnValueOnce(node).mockResolvedValueOnce({ error: null });
    await unfollowUser('u1', 'u2');
    expect(node.eq).toHaveBeenNthCalledWith(1, 'follower_id', 'u1');
    expect(node.eq).toHaveBeenNthCalledWith(2, 'followee_id', 'u2');
  });
});

describe('ブックマーク', () => {
  it('addBookmark は重複 (23505) を成功として扱い、他のエラーは投げる', async () => {
    const node = chain({ error: { code: '23505', message: 'dup' } });
    node.insert = jest.fn().mockResolvedValue({ error: { code: '23505', message: 'dup' } });
    await expect(addBookmark('u1', 'p1')).resolves.toBeUndefined();
    expect(node.insert).toHaveBeenCalledWith({ user_id: 'u1', post_id: 'p1' });

    node.insert = jest.fn().mockResolvedValue({ error: { code: '42501', message: 'denied' } });
    await expect(addBookmark('u1', 'p1')).rejects.toThrow('ブックマークできませんでした');
  });

  it('removeBookmark は user_id と post_id で絞って消す', async () => {
    const node = chain({ error: null });
    node.eq = jest.fn().mockReturnValueOnce(node).mockResolvedValueOnce({ error: null });
    await expect(removeBookmark('u1', 'p1')).resolves.toBeUndefined();
    expect(node.eq).toHaveBeenNthCalledWith(1, 'user_id', 'u1');
    expect(node.eq).toHaveBeenNthCalledWith(2, 'post_id', 'p1');
  });

  it('fetchBookmarkedIds は post_id の配列を返す', async () => {
    const node = chain({ data: [], error: null });
    node.eq = jest
      .fn()
      .mockResolvedValue({ data: [{ post_id: 'p1' }, { post_id: 'p2' }], error: null });
    await expect(fetchBookmarkedIds('u1')).resolves.toEqual(['p1', 'p2']);
  });
});

describe('fetchBookmarkedPosts', () => {
  const mark = (n: number, createdAt = `2026-11-25T00:00:${String(n).padStart(2, '0')}Z`) => ({
    post_id: `p${n}`,
    created_at: createdAt,
  });
  const postRow = (id: string) => ({ ...row, id });

  // from('bookmarks') と from('posts') を、それぞれの結果で差し替える。
  function tables(marks: unknown, posts: unknown = { data: [], error: null }) {
    const markNode: Record<string, jest.Mock> = {};
    for (const name of ['select', 'eq', 'or', 'order']) markNode[name] = jest.fn(() => markNode);
    markNode.limit = jest.fn().mockResolvedValue(marks);
    // posts は .eq('likes.user_id').eq('my_repost.author_id') の後に await される。
    const postNode: Record<string, jest.Mock> = {};
    for (const name of ['select', 'in', 'eq']) postNode[name] = jest.fn(() => postNode);
    postNode.then = jest.fn((resolve, reject) => Promise.resolve(posts).then(resolve, reject));
    from.mockImplementation(((table: string) =>
      table === 'bookmarks' ? markNode : postNode) as never);
    return { markNode, postNode };
  }

  it('カーソルなしで先頭の 20 件と次のカーソルを返す', async () => {
    const marks = Array.from({ length: 20 }, (_, i) => mark(20 - i));
    const { markNode, postNode } = tables(
      { data: marks, error: null },
      // posts は順不同で返ってくる
      { data: [...marks].reverse().map((m) => postRow(m.post_id)), error: null },
    );
    const page = await fetchBookmarkedPosts('u1');
    expect(markNode.eq).toHaveBeenCalledWith('user_id', 'u1');
    expect(markNode.or).not.toHaveBeenCalled();
    expect(markNode.order).toHaveBeenNthCalledWith(1, 'created_at', { ascending: false });
    expect(markNode.order).toHaveBeenNthCalledWith(2, 'post_id', { ascending: false });
    expect(markNode.limit).toHaveBeenCalledWith(20);
    expect(postNode.in).toHaveBeenCalledWith(
      'id',
      marks.map((m) => m.post_id),
    );
    // ブックマークした順に並べ直す
    expect(page.posts.map((p) => p.id)).toEqual(marks.map((m) => m.post_id));
    expect(page.nextCursor).toEqual({ createdAt: marks[19].created_at, postId: 'p1' });
  });

  it('20 件未満なら次のカーソルは null', async () => {
    tables(
      { data: [mark(2), mark(1)], error: null },
      { data: [postRow('p1'), postRow('p2')], error: null },
    );
    const page = await fetchBookmarkedPosts('u1');
    expect(page.posts.map((p) => p.id)).toEqual(['p2', 'p1']);
    expect(page.nextCursor).toBeNull();
  });

  it('カーソルを渡すと、(created_at, post_id) がその前の行から読む', async () => {
    const at = '2026-11-25T00:00:00.123456+00:00';
    const { markNode } = tables(
      { data: [mark(3, at)], error: null },
      { data: [postRow('p3')], error: null },
    );
    const page = await fetchBookmarkedPosts('u1', { createdAt: at, postId: 'p5' }, 1);
    // 同じ時刻の行は post_id で境目を決め、重複も抜けもなく続きを読む。
    expect(markNode.or).toHaveBeenCalledWith(
      `created_at.lt."${at}",and(created_at.eq."${at}",post_id.lt.p5)`,
    );
    expect(page.nextCursor).toEqual({ createdAt: at, postId: 'p3' });
  });

  it('投稿が消えて飛ばした分があっても、ブックマークの行が limit 件なら続きがある', async () => {
    tables({ data: [mark(2), mark(1)], error: null }, { data: [postRow('p2')], error: null });
    const page = await fetchBookmarkedPosts('u1', null, 2);
    expect(page.posts.map((p) => p.id)).toEqual(['p2']);
    expect(page.nextCursor).toEqual({ createdAt: mark(1).created_at, postId: 'p1' });
  });

  it('0 件なら空の配列で、posts を読まない', async () => {
    tables({ data: [], error: null });
    await expect(fetchBookmarkedPosts('u1')).resolves.toEqual({ posts: [], nextCursor: null });
    expect(from).not.toHaveBeenCalledWith('posts');
  });

  it('失敗すると Error になる', async () => {
    tables({ data: null, error: { message: 'boom' } });
    await expect(fetchBookmarkedPosts('u1')).rejects.toThrow(
      'ブックマークを読み込めませんでした: boom',
    );
    tables({ data: [mark(1)], error: null }, { data: null, error: { message: 'nope' } });
    await expect(fetchBookmarkedPosts('u1')).rejects.toThrow('投稿を読み込めませんでした: nope');
  });
});

describe('repostPost', () => {
  it('posts に repost_of つき・本文空で insert する', async () => {
    const node = chain({});
    node.insert = jest.fn().mockResolvedValue({ error: null });
    await repostPost('u1', 'p1');
    expect(from).toHaveBeenCalledWith('posts');
    expect(node.insert).toHaveBeenCalledWith({ author_id: 'u1', repost_of: 'p1', body: '' });
  });

  it('すでにリポスト済み (23505) は成功として扱う', async () => {
    const node = chain({});
    node.insert = jest.fn().mockResolvedValue({ error: { code: '23505', message: 'dup' } });
    await expect(repostPost('u1', 'p1')).resolves.toBeUndefined();
  });

  it('それ以外の失敗は Error になる', async () => {
    const node = chain({});
    node.insert = jest.fn().mockResolvedValue({ error: { code: '42501', message: 'denied' } });
    await expect(repostPost('u1', 'p1')).rejects.toThrow('リポストできませんでした: denied');
  });
});

describe('unrepostPost', () => {
  it('自分のリポスト行だけを delete する。0 件でも成功', async () => {
    const node = chain({ error: null });
    node.eq = jest.fn().mockReturnValueOnce(node).mockResolvedValueOnce({ error: null });
    await expect(unrepostPost('u1', 'p1')).resolves.toBeUndefined();
    expect(node.eq).toHaveBeenNthCalledWith(1, 'author_id', 'u1');
    expect(node.eq).toHaveBeenNthCalledWith(2, 'repost_of', 'p1');
  });

  it('失敗は Error になる', async () => {
    const node = chain({});
    node.eq = jest
      .fn()
      .mockReturnValueOnce(node)
      .mockResolvedValueOnce({ error: { message: 'x' } });
    await expect(unrepostPost('u1', 'p1')).rejects.toThrow('リポストを取り消せませんでした: x');
  });
});
