import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { ErrorMessages } from '@/components/error-messages';
import { Screen } from '@/components/screen';
import { useAuthStore } from '@/features/auth/auth-store';
import { PostCard } from '@/features/posts/post-card';
import {
  flattenTimeline,
  useBookmarkedIds,
  useDeletePost,
  useToggleBookmark,
  useToggleLike,
  useToggleRepost,
} from '@/features/posts/use-posts';
import {
  normalizeQuery,
  useDebouncedValue,
  useSearchPosts,
  useSearchUsers,
} from '@/features/search/use-search';
import { usePullToRefresh } from '@/lib/use-pull-to-refresh';

type SearchTab = 'posts' | 'users';

const TABS: { key: SearchTab; label: string }[] = [
  { key: 'posts', label: '投稿' },
  { key: 'users', label: 'ユーザー' },
];

export default function SearchScreen() {
  const userId = useAuthStore((state) => state.session?.user.id);
  const [text, setText] = useState('');
  const [tab, setTab] = useState<SearchTab>('posts');
  const query = normalizeQuery(useDebouncedValue(text));
  const posts = useSearchPosts(query);
  const users = useSearchUsers(query);
  const toggleLike = useToggleLike();
  const toggleRepost = useToggleRepost();
  const deletePost = useDeletePost();
  const toggleBookmark = useToggleBookmark();
  const bookmarkedIds = useBookmarkedIds().data;
  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds ?? []), [bookmarkedIds]);
  const postList = useMemo(() => flattenTimeline(posts.data), [posts.data]);

  const active = tab === 'posts' ? posts : users;
  // 引っぱって更新したときは、開いているタブの結果を読み直す。検索の語が空なら何もしない。
  const pullToRefresh = usePullToRefresh(() => active.refetch(), { enabled: query.length > 0 });
  const emptyMessage =
    query.length === 0
      ? 'キーワードを入力してください'
      : active.isPending
        ? '検索中…'
        : '見つかりませんでした';

  return (
    <Screen>
      <View className="gap-3 border-b border-border px-4 py-3">
        <Text className="text-xl font-extrabold text-foreground">検索</Text>
        <TextInput
          accessibilityLabel="検索キーワード"
          placeholder="キーワードで検索"
          value={text}
          onChangeText={setText}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          className="rounded-xl border border-border bg-surface px-4 py-3 text-base text-foreground"
        />
      </View>
      <View accessibilityRole="tablist" className="flex-row border-b border-border">
        {TABS.map(({ key, label }) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: tab === key }}
            onPress={() => setTab(key)}
            className="flex-1 items-center py-3"
          >
            <Text className={tab === key ? 'font-bold text-foreground' : 'text-muted'}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      <ErrorMessages kind="load" errors={[active.error]} />
      <ErrorMessages
        kind="action"
        errors={[toggleLike.error, toggleRepost.error, toggleBookmark.error, deletePost.error]}
      />
      {tab === 'posts' ? (
        <FlashList
          testID="search-posts"
          data={query.length > 0 ? postList : []}
          keyExtractor={(post) => post.entryId}
          renderItem={({ item }) => (
            <PostCard
              post={item}
              canDelete={item.authorId === userId}
              onDelete={(id) => deletePost.mutate(id)}
              onToggleLike={(postId, liked) => toggleLike.mutate({ postId, liked })}
              onToggleRepost={(postId, reposted) => toggleRepost.mutate({ postId, reposted })}
              currentUserId={userId}
              bookmarked={bookmarkedSet.has(item.id)}
              onToggleBookmark={
                userId
                  ? (postId, bookmarked) => toggleBookmark.mutate({ postId, bookmarked })
                  : undefined
              }
              onPressAuthor={(handle) =>
                router.push({ pathname: '/user/[handle]', params: { handle } })
              }
              onPress={(id) => router.push({ pathname: '/post/[id]', params: { id } })}
            />
          )}
          onEndReached={() => {
            if (posts.hasNextPage && !posts.isFetchingNextPage) void posts.fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          refreshing={pullToRefresh.refreshing}
          onRefresh={pullToRefresh.onRefresh}
          ListEmptyComponent={
            <Text className="px-4 py-6 text-center text-muted">{emptyMessage}</Text>
          }
        />
      ) : (
        <FlashList
          testID="search-users"
          data={query.length > 0 ? (users.data ?? []) : []}
          keyExtractor={(user) => user.id}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`@${item.handle} のプロフィールを開く`}
              onPress={() =>
                router.push({ pathname: '/user/[handle]', params: { handle: item.handle } })
              }
              className="flex-row items-center gap-3 border-b border-border px-4 py-3"
            >
              <Avatar storageKey={item.avatarUrl} name={item.displayName} size={48} />
              <View className="flex-1">
                <Text className="text-base font-bold text-foreground" numberOfLines={1}>
                  {item.displayName}
                </Text>
                <Text className="text-sm text-muted" numberOfLines={1}>
                  @{item.handle}
                </Text>
                {item.bio ? (
                  <Text className="text-sm text-foreground" numberOfLines={2}>
                    {item.bio}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          )}
          refreshing={pullToRefresh.refreshing}
          onRefresh={pullToRefresh.onRefresh}
          ListEmptyComponent={
            <Text className="px-4 py-6 text-center text-muted">{emptyMessage}</Text>
          }
        />
      )}
    </Screen>
  );
}
