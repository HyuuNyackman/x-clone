import { removeImages, uploadImage } from '@/features/media/media-api';
import type { ProcessedImage } from '@/features/media/image-processing';
import { isDeletedQuote, QUOTE_DELETED_MESSAGE, type DeletedQuote } from '@/features/posts/quote';
import { supabase } from '@/lib/supabase';

export { isDeletedQuote, QUOTE_DELETED_MESSAGE, type DeletedQuote };

export type PostMedia = { storageKey: string; width: number; height: number };

// 1 投稿に付けられる画像の上限 (post_media_sort_order_range と揃える)。
export const MAX_POST_IMAGES = 4;

export type PostAuthor = { handle: string; displayName: string; avatarUrl: string | null };

// 引用先の投稿 (埋め込みで出す分だけ)。
export type QuotedPost = {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
  author: PostAuthor;
  media: PostMedia[];
  // 引用先もまた引用なら true。埋め込みは 1 段だけなので、中の引用は「引用を含む投稿」とだけ出す。
  isQuote: boolean;
};

// 一覧の 1 行 (エントリ) と、表示する投稿 (ADR-0040、設計メモ 5.4)。
// id などは表示する投稿 (リポストなら元の投稿)。いいね・ブックマーク・削除は id で行う。
// entryId / entryCreatedAt は一覧の key とページ送りのカーソルに使う (リポストならリポスト行、
// そうでなければ投稿そのもの)。テーブルを直接読む経路では、いつも投稿そのもの。
export type Post = {
  id: string;
  entryId: string;
  entryCreatedAt: string;
  // リポストした人。リポストのエントリでなければ null。
  repostedBy: { id: string; handle: string; displayName: string } | null;
  authorId: string;
  body: string;
  createdAt: string;
  replyCount: number;
  likeCount: number;
  likedByMe: boolean;
  repostCount: number;
  repostedByMe: boolean;
  author: PostAuthor;
  // 表示順。画像がなければ空配列。
  media: PostMedia[];
  // 引用の投稿か (作成時に DB が立てる。引用先が消えても true のまま)。
  isQuote: boolean;
  // 引用でない: null / 引用先が消えた: { deleted: true } / ある: 埋め込みの中身 (設計メモ 5.4)。
  quote: QuotedPost | DeletedQuote | null;
};

type ProfileEmbed = { handle: string; display_name: string; avatar_url: string | null };

type PostRow = {
  id: string;
  // リポスト行なら元の投稿の id。
  repost_of?: string | null;
  author_id: string;
  body: string;
  created_at: string;
  is_quote?: boolean | null;
  reply_count: number;
  like_count: number;
  repost_count: number;
  // 自分の行だけを埋め込む (likes(user_id) を user_id で絞る)。無ければ空配列。
  likes?: { user_id: string }[] | null;
  // 自分のリポスト行だけを埋め込む (my_repost.author_id で絞る)。無ければ空配列。
  my_repost?: { id: string }[] | null;
  profiles: ProfileEmbed | null;
  post_media?: MediaRow[] | null;
  quoted?: {
    id: string;
    author_id: string;
    body: string;
    created_at: string;
    is_quote?: boolean | null;
    profiles: ProfileEmbed | null;
    post_media?: MediaRow[] | null;
  } | null;
};

type MediaRow = { storage_key: string; width: number; height: number; sort_order: number };

function toMedia(rows: MediaRow[] | null | undefined): PostMedia[] {
  return [...(rows ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((m) => ({ storageKey: m.storage_key, width: m.width, height: m.height }));
}

const MEDIA_COLUMNS = 'post_media(storage_key, width, height, sort_order)';
const AUTHOR_COLUMNS = 'profiles!posts_author_id_fkey(handle, display_name, avatar_url)';

// テーブルを直接読むときの列。posts には自分自身への FK が 3 本あるので、FK 名ではなく列名で向きを決める
// (FK 名だと親・子の両方に当たり、PostgREST が曖昧と判断する)。
// - my_repost: posts!repost_of (この投稿を repost_of に持つ行 = この投稿のリポスト)。自分の行だけに絞って使う。
// - quoted: quote_of (この行の quote_of が指す投稿 = 引用先)。posts!quote_of と書くと逆向き
//   (この投稿を引用した行の一覧) になるので、列名だけで書く。
const COLUMNS = `id, repost_of, author_id, body, created_at, is_quote, reply_count, like_count, repost_count, likes(user_id), my_repost:posts!repost_of(id), ${AUTHOR_COLUMNS}, ${MEDIA_COLUMNS}, quoted:quote_of(id, author_id, body, created_at, is_quote, ${AUTHOR_COLUMNS}, ${MEDIA_COLUMNS})`;

// ログインしていないとき、likes の埋め込みを 0 件にするためのダミー (どの user_id にも一致しない)。
const NO_USER = '00000000-0000-0000-0000-000000000000';

// 1 ページの件数。
export const TIMELINE_PAGE_SIZE = 20;

// 続きを読む位置。直前のページの最後のエントリの (entryCreatedAt, entryId)。
export type TimelineCursor = { createdAt: string; id: string };

export type TimelinePage = { posts: Post[]; nextCursor: TimelineCursor | null };

// get_timeline・get_user_posts・search_posts の 1 行 (エントリ、設計メモ 5.1)。
export type EntryRow = {
  entry_id: string;
  entry_created_at: string;
  reposted_by_id: string | null;
  reposted_by_handle: string | null;
  reposted_by_display_name: string | null;
  id: string;
  author_id: string;
  body: string;
  created_at: string;
  is_quote: boolean | null;
  handle: string;
  display_name: string;
  avatar_url: string | null;
  reply_count: number;
  like_count: number;
  liked_by_me: boolean;
  repost_count: number;
  reposted_by_me: boolean;
  quote_of: string | null;
  quoted_author_id: string | null;
  quoted_handle: string | null;
  quoted_display_name: string | null;
  quoted_avatar_url: string | null;
  quoted_body: string | null;
  quoted_created_at: string | null;
  quoted_is_quote: boolean | null;
};

function toAuthor(profile: ProfileEmbed | null | undefined): PostAuthor {
  return {
    handle: profile?.handle ?? '',
    displayName: profile?.display_name ?? '',
    avatarUrl: profile?.avatar_url ?? null,
  };
}

// 引用でない: null / 引用先が消えた: { deleted: true } / ある: 中身。
// 引用先が消えると quote_of が null (set null) になり、埋め込みも null になる。is_quote だけが残る。
function toQuote(isQuote: boolean, quoted: QuotedPost | null): Post['quote'] {
  if (quoted) return quoted;
  return isQuote ? { deleted: true } : null;
}

function toPost(row: PostRow): Post {
  const q = row.quoted;
  // is_quote を読まない古い形の行でも、引用先があれば引用として扱う。
  const isQuote = Boolean(row.is_quote) || Boolean(q);
  return {
    id: row.id,
    // テーブルを直接読む経路では、エントリは投稿そのもの。
    entryId: row.id,
    entryCreatedAt: row.created_at,
    repostedBy: null,
    authorId: row.author_id,
    body: row.body,
    createdAt: row.created_at,
    replyCount: row.reply_count,
    likeCount: row.like_count,
    likedByMe: (row.likes?.length ?? 0) > 0,
    repostCount: row.repost_count ?? 0,
    repostedByMe: (row.my_repost?.length ?? 0) > 0,
    author: toAuthor(row.profiles),
    media: toMedia(row.post_media),
    isQuote,
    quote: toQuote(
      isQuote,
      q
        ? {
            id: q.id,
            authorId: q.author_id,
            body: q.body,
            createdAt: q.created_at,
            author: toAuthor(q.profiles),
            media: toMedia(q.post_media),
            isQuote: Boolean(q.is_quote),
          }
        : null,
    ),
  };
}

// RPC のエントリの行を Post にする。画像は後から attachMedia で付ける。
export function entryToPost(row: EntryRow): Post {
  const hasQuoted = Boolean(row.quote_of && row.quoted_author_id);
  const isQuote = Boolean(row.is_quote) || hasQuoted;
  return {
    id: row.id,
    entryId: row.entry_id,
    entryCreatedAt: row.entry_created_at,
    repostedBy: row.reposted_by_id
      ? {
          id: row.reposted_by_id,
          handle: row.reposted_by_handle ?? '',
          displayName: row.reposted_by_display_name ?? '',
        }
      : null,
    authorId: row.author_id,
    body: row.body,
    createdAt: row.created_at,
    replyCount: row.reply_count,
    likeCount: row.like_count,
    likedByMe: row.liked_by_me,
    repostCount: row.repost_count,
    repostedByMe: row.reposted_by_me,
    author: { handle: row.handle, displayName: row.display_name, avatarUrl: row.avatar_url },
    media: [],
    isQuote,
    // 引用先が消えると quote_of が null になり、quoted_* も null になる (is_quote は true のまま)。
    quote: toQuote(
      isQuote,
      hasQuoted
        ? {
            id: row.quote_of ?? '',
            authorId: row.quoted_author_id ?? '',
            body: row.quoted_body ?? '',
            createdAt: row.quoted_created_at ?? '',
            author: {
              handle: row.quoted_handle ?? '',
              displayName: row.quoted_display_name ?? '',
              avatarUrl: row.quoted_avatar_url ?? null,
            },
            media: [],
            isQuote: Boolean(row.quoted_is_quote),
          }
        : null,
    ),
  };
}

// RPC の結果には画像が含まれないので、post_media をまとめて 1 回で読んで付ける (引用先の分も)。
export async function attachMedia(posts: Post[]): Promise<void> {
  if (posts.length === 0) return;
  const quoted = (p: Post) => (p.quote && !isDeletedQuote(p.quote) ? p.quote : null);
  const ids = [
    ...new Set(
      posts.flatMap((p) => {
        const q = quoted(p);
        return q ? [p.id, q.id] : [p.id];
      }),
    ),
  ];
  const { data, error } = await supabase
    .from('post_media')
    .select('post_id, storage_key, width, height, sort_order')
    .in('post_id', ids);
  if (error) throw new Error(`画像を読み込めませんでした: ${error.message}`);
  const byPost = new Map<string, MediaRow[]>();
  for (const row of (data ?? []) as (MediaRow & { post_id: string })[]) {
    byPost.set(row.post_id, [...(byPost.get(row.post_id) ?? []), row]);
  }
  for (const post of posts) {
    post.media = toMedia(byPost.get(post.id));
    const q = quoted(post);
    if (q) q.media = toMedia(byPost.get(q.id));
  }
}

// エントリの RPC の結果を 1 ページにする。
export async function toEntryPage(data: unknown, limit: number): Promise<TimelinePage> {
  const posts = ((data ?? []) as EntryRow[]).map(entryToPost);
  await attachMedia(posts);
  return toPage(posts, limit);
}

// タイムライン取得 RPC (get_timeline) で 1 ページ読む。(entry_created_at, entry_id) のカーソルなので、
// リポストが混ざっても重複も欠落も出ない。
export async function fetchTimelinePage(
  cursor: TimelineCursor | null,
  limit = TIMELINE_PAGE_SIZE,
  followingOnly = false,
): Promise<TimelinePage> {
  const { data, error } = await supabase.rpc('get_timeline', {
    p_before_created_at: cursor?.createdAt,
    p_before_id: cursor?.id,
    p_limit: limit,
    p_following_only: followingOnly,
  });
  if (error) throw new Error(`タイムラインを読み込めませんでした: ${error.message}`);
  return toEntryPage(data, limit);
}

// リプライ一覧・プロフィールの投稿タブの 1 ページの件数。
export const REPLIES_PAGE_SIZE = 20;
export const USER_POSTS_PAGE_SIZE = 20;

// (created_at, id) のカーソルより後ろだけに絞る条件 (PostgREST の or)。値は引用符で囲む。
function afterCursor(cursor: TimelineCursor, direction: 'asc' | 'desc'): string {
  const op = direction === 'asc' ? 'gt' : 'lt';
  const at = `"${cursor.createdAt}"`;
  return `created_at.${op}.${at},and(created_at.eq.${at},id.${op}.${cursor.id})`;
}

// カーソルはエントリの (entryCreatedAt, entryId)。リポストのエントリでは、表示する投稿の
// (createdAt, id) と違うので、こちらを使わないとページの境目で重複・欠落が出る。
export function toPage(posts: Post[], limit: number): TimelinePage {
  const last = posts[posts.length - 1];
  return {
    posts,
    // 件数が満たないなら、もう続きはない。
    nextCursor:
      last && posts.length >= limit ? { createdAt: last.entryCreatedAt, id: last.entryId } : null,
  };
}

// likes と my_repost の埋め込みは、自分の行だけに絞る (.eq('likes.user_id', me).eq('my_repost.author_id', me))。
// ログインしていなければ NO_USER で 0 件にする。

// 投稿 1 件を読む。消えている (または見えない) ときは null。
export async function fetchPost(postId: string, userId?: string): Promise<Post | null> {
  const { data, error } = await supabase
    .from('posts')
    .select(COLUMNS)
    .eq('id', postId)
    .eq('likes.user_id', userId ?? NO_USER)
    .eq('my_repost.author_id', userId ?? NO_USER)
    .maybeSingle();
  if (error) throw new Error(`投稿を読み込めませんでした: ${error.message}`);
  if (!data) return null;
  const row = data as unknown as PostRow;
  // リポスト行の id が渡されたら、元の投稿を読み直して返す (設計メモ 5.3)。
  if (row.repost_of) return fetchPost(row.repost_of, userId);
  return toPost(row);
}

// 投稿へのリプライを、古い順に 1 ページ読む。(created_at, id) のカーソルなので、重複も欠落も出ない。
export async function fetchRepliesPage(
  postId: string,
  cursor: TimelineCursor | null,
  userId?: string,
  limit = REPLIES_PAGE_SIZE,
): Promise<TimelinePage> {
  let query = supabase
    .from('posts')
    .select(COLUMNS)
    .eq('reply_to', postId)
    .eq('likes.user_id', userId ?? NO_USER)
    .eq('my_repost.author_id', userId ?? NO_USER);
  if (cursor) query = query.or(afterCursor(cursor, 'asc'));
  const { data, error } = await query
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
    .limit(limit);
  if (error) throw new Error(`リプライを読み込めませんでした: ${error.message}`);
  return toPage(((data ?? []) as unknown as PostRow[]).map(toPost), limit);
}

// 投稿の参照先。リプライか引用のどちらか 1 つだけ (posts_single_kind)。
export type PostReference = { replyTo?: string; quoteOf?: string };

// 投稿を作る。画像があれば、自分のフォルダへアップロードして post_media に紐付ける。
// 途中で失敗したら、作った投稿とアップロード済みの画像を片付ける。
export async function createPost(
  authorId: string,
  body: string,
  { replyTo, quoteOf }: PostReference = {},
  images: ProcessedImage[] = [],
): Promise<Post> {
  if (replyTo && quoteOf) throw new Error('リプライと引用は同時にできません');
  const keys: string[] = [];
  try {
    for (const image of images) keys.push(await uploadImage('post-media', authorId, image));
  } catch (e) {
    await removeImages('post-media', keys);
    throw e;
  }

  const { data, error } = await supabase
    .from('posts')
    .insert({
      author_id: authorId,
      body,
      ...(replyTo ? { reply_to: replyTo } : {}),
      ...(quoteOf ? { quote_of: quoteOf } : {}),
    })
    .select(COLUMNS)
    .single();
  if (error) {
    await removeImages('post-media', keys);
    // 引用先が送信の前に消えていると、quote_of の FK 違反 (23503) になる。
    if (quoteOf && error.code === '23503') throw new Error(QUOTE_DELETED_MESSAGE);
    throw new Error(`投稿できませんでした: ${error.message}`);
  }
  const post = toPost(data as unknown as PostRow);
  if (images.length === 0) return post;

  const rows = images.map((image, i) => ({
    post_id: post.id,
    storage_key: keys[i],
    width: image.width,
    height: image.height,
    sort_order: i,
  }));
  const { error: mediaError } = await supabase.from('post_media').insert(rows);
  if (mediaError) {
    await supabase.from('posts').delete().eq('id', post.id);
    await removeImages('post-media', keys);
    throw new Error(`画像を保存できませんでした: ${mediaError.message}`);
  }
  return {
    ...post,
    media: images.map((image, i) => ({
      storageKey: keys[i],
      width: image.width,
      height: image.height,
    })),
  };
}

export async function deletePost(postId: string): Promise<void> {
  const { error } = await supabase.from('posts').delete().eq('id', postId);
  if (error) throw new Error(`投稿を削除できませんでした: ${error.message}`);
}

// いいねする。複合主キー (user_id, post_id) の重複 (23505) は、すでにいいね済みなので成功として扱う。
export async function likePost(userId: string, postId: string): Promise<void> {
  const { error } = await supabase.from('likes').insert({ user_id: userId, post_id: postId });
  if (error && error.code !== '23505') {
    throw new Error(`いいねできませんでした: ${error.message}`);
  }
}

// いいねを取り消す。無い行の delete は 0 件で成功するので、二重に取り消しても安全。
export async function unlikePost(userId: string, postId: string): Promise<void> {
  const { error } = await supabase
    .from('likes')
    .delete()
    .eq('user_id', userId)
    .eq('post_id', postId);
  if (error) throw new Error(`いいねを取り消せませんでした: ${error.message}`);
}

// リポストする。同じ人が同じ投稿を 2 回リポストすると部分一意インデックスで 23505 になるので、
// すでにリポスト済みとして成功扱いにする。本文は空文字 (posts_body_required)。
export async function repostPost(userId: string, postId: string): Promise<void> {
  const { error } = await supabase
    .from('posts')
    .insert({ author_id: userId, repost_of: postId, body: '' });
  if (error && error.code !== '23505') {
    throw new Error(`リポストできませんでした: ${error.message}`);
  }
}

// リポストを取り消す (自分のリポスト行を消す)。無い行の delete は 0 件で成功するので、二重に取り消しても安全。
export async function unrepostPost(userId: string, postId: string): Promise<void> {
  const { error } = await supabase
    .from('posts')
    .delete()
    .eq('author_id', userId)
    .eq('repost_of', postId);
  if (error) throw new Error(`リポストを取り消せませんでした: ${error.message}`);
}

// 自分がフォローしている人の id のうち、authorIds に含まれるもの。
// 表示中の投稿の投稿者だけを in で引くので、フォロー数が多くても件数は画面の分に収まる。
export async function fetchFollowingIds(userId: string, authorIds: string[]): Promise<string[]> {
  if (authorIds.length === 0) return [];
  const { data, error } = await supabase
    .from('follows')
    .select('followee_id')
    .eq('follower_id', userId)
    .in('followee_id', authorIds);
  if (error) throw new Error(`フォロー中の一覧を読み込めませんでした: ${error.message}`);
  return (data ?? []).map((row) => row.followee_id as string);
}

// フォローする。複合主キーの重複 (23505) は、すでにフォロー済みなので成功として扱う。
export async function followUser(userId: string, targetId: string): Promise<void> {
  const { error } = await supabase
    .from('follows')
    .insert({ follower_id: userId, followee_id: targetId });
  if (error && error.code !== '23505') {
    throw new Error(`フォローできませんでした: ${error.message}`);
  }
}

// フォローを解除する。無い行の delete は 0 件で成功するので、二重に解除しても安全。
export async function unfollowUser(userId: string, targetId: string): Promise<void> {
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', userId)
    .eq('followee_id', targetId);
  if (error) throw new Error(`フォローを解除できませんでした: ${error.message}`);
}

// ある人の投稿とリポスト (リプライを除く) を新しい順に 1 ページ読む (RPC get_user_posts)。
export async function fetchUserPostsPage(
  authorId: string,
  cursor: TimelineCursor | null,
  limit = USER_POSTS_PAGE_SIZE,
): Promise<TimelinePage> {
  const { data, error } = await supabase.rpc('get_user_posts', {
    p_author_id: authorId,
    p_before_created_at: cursor?.createdAt,
    p_before_id: cursor?.id,
    p_limit: limit,
  });
  if (error) throw new Error(`投稿を読み込めませんでした: ${error.message}`);
  return toEntryPage(data, limit);
}

// ブックマーク一覧の 1 ページの件数。
export const BOOKMARKS_PAGE_SIZE = 20;

// ブックマーク一覧の続きを読む位置。直前のページの最後のブックマークの (created_at, post_id)。
// 投稿の created_at ではなく、ブックマークした時刻で並べる。
export type BookmarkCursor = { createdAt: string; postId: string };

export type BookmarksPage = { posts: Post[]; nextCursor: BookmarkCursor | null };

// 自分がブックマークした投稿の id 一覧。
export async function fetchBookmarkedIds(userId: string): Promise<string[]> {
  const { data, error } = await supabase.from('bookmarks').select('post_id').eq('user_id', userId);
  if (error) throw new Error(`ブックマークを読み込めませんでした: ${error.message}`);
  return (data ?? []).map((row) => row.post_id as string);
}

// ブックマークする。複合主キーの重複 (23505) は、すでにブックマーク済みなので成功として扱う。
export async function addBookmark(userId: string, postId: string): Promise<void> {
  const { error } = await supabase.from('bookmarks').insert({ user_id: userId, post_id: postId });
  if (error && error.code !== '23505') {
    throw new Error(`ブックマークできませんでした: ${error.message}`);
  }
}

// ブックマークを解除する。無い行の delete は 0 件で成功するので、二重に解除しても安全。
export async function removeBookmark(userId: string, postId: string): Promise<void> {
  const { error } = await supabase
    .from('bookmarks')
    .delete()
    .eq('user_id', userId)
    .eq('post_id', postId);
  if (error) throw new Error(`ブックマークを解除できませんでした: ${error.message}`);
}

// 自分のブックマークした投稿を、ブックマークした新しい順に 1 ページ読む。
// RLS で自分の行しか見えないが、user_id でも絞る。
export async function fetchBookmarkedPosts(
  userId: string,
  cursor: BookmarkCursor | null = null,
  limit = BOOKMARKS_PAGE_SIZE,
): Promise<BookmarksPage> {
  let markQuery = supabase.from('bookmarks').select('post_id, created_at').eq('user_id', userId);
  if (cursor) {
    // (created_at, post_id) がカーソルより前の行だけ。同じ時刻の行は post_id で境目を決める。
    const at = `"${cursor.createdAt}"`;
    markQuery = markQuery.or(
      `created_at.lt.${at},and(created_at.eq.${at},post_id.lt.${cursor.postId})`,
    );
  }
  const { data: marks, error: markError } = await markQuery
    .order('created_at', { ascending: false })
    .order('post_id', { ascending: false })
    .limit(limit);
  if (markError) throw new Error(`ブックマークを読み込めませんでした: ${markError.message}`);
  const rows = (marks ?? []) as { post_id: string; created_at: string }[];
  const last = rows[rows.length - 1];
  // 件数はブックマークの行で数える (投稿が消えて飛ばした分があっても、続きはある)。
  const nextCursor =
    last && rows.length >= limit ? { createdAt: last.created_at, postId: last.post_id } : null;
  const ids = rows.map((row) => row.post_id);
  if (ids.length === 0) return { posts: [], nextCursor };

  const { data, error } = await supabase
    .from('posts')
    .select(COLUMNS)
    .in('id', ids)
    .eq('likes.user_id', userId)
    .eq('my_repost.author_id', userId);
  if (error) throw new Error(`投稿を読み込めませんでした: ${error.message}`);
  const byId = new Map(((data ?? []) as unknown as PostRow[]).map((row) => [row.id, toPost(row)]));
  // 投稿が消えている (連鎖削除の途中など) 分は飛ばし、ブックマークした順に並べ直す。
  return { posts: ids.flatMap((id) => byId.get(id) ?? []), nextCursor };
}
