import {
  TIMELINE_PAGE_SIZE,
  toEntryPage,
  type TimelineCursor,
  type TimelinePage,
} from '@/features/posts/posts-api';
import type { Profile } from '@/features/profile/profile-api';
import { supabase } from '@/lib/supabase';

type SearchUserRow = {
  id: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
};

// 投稿の検索 (RPC search_posts)。get_timeline と同じ (entry_created_at, entry_id) のカーソルで続きを読む。
export async function searchPostsPage(
  query: string,
  cursor: TimelineCursor | null,
  limit = TIMELINE_PAGE_SIZE,
): Promise<TimelinePage> {
  const { data, error } = await supabase.rpc('search_posts', {
    p_query: query,
    p_before_created_at: cursor?.createdAt,
    p_before_id: cursor?.id,
    p_limit: limit,
  });
  if (error) throw new Error(`投稿を検索できませんでした: ${error.message}`);
  return toEntryPage(data, limit);
}

// ユーザーの検索 (RPC search_users)。ページ送りはなく、上位の件数だけ返す。
export const USER_SEARCH_LIMIT = 20;

export async function searchUsers(query: string): Promise<Profile[]> {
  const { data, error } = await supabase.rpc('search_users', {
    p_query: query,
    p_limit: USER_SEARCH_LIMIT,
  });
  if (error) throw new Error(`ユーザーを検索できませんでした: ${error.message}`);
  return ((data ?? []) as unknown as SearchUserRow[]).map((row) => ({
    id: row.id,
    handle: row.handle,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    bio: row.bio,
  }));
}
