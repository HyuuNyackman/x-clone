import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { ErrorMessages } from '@/components/error-messages';
import { Screen } from '@/components/screen';
import { useAuthStore } from '@/features/auth/auth-store';
import { PostCard } from '@/features/posts/post-card';
import {
  authorIdsOf,
  flattenTimeline,
  useBookmarkedIds,
  useDeletePost,
  useFollowingIds,
  useTimeline,
  useToggleBookmark,
  useToggleFollow,
  useToggleLike,
  useToggleRepost,
  type TimelineTab,
} from '@/features/posts/use-posts';
import { usePullToRefresh } from '@/lib/use-pull-to-refresh';

const TABS: { key: TimelineTab; label: string }[] = [
  { key: 'recommended', label: 'おすすめ' },
  { key: 'following', label: 'フォロー中' },
];

export default function HomeScreen() {
  const userId = useAuthStore((state) => state.session?.user.id);
  const [tab, setTab] = useState<TimelineTab>('recommended');
  const timeline = useTimeline(tab);
  const deletePost = useDeletePost();
  const toggleLike = useToggleLike();
  const toggleRepost = useToggleRepost();
  const toggleFollow = useToggleFollow();
  const toggleBookmark = useToggleBookmark();
  const bookmarkedIds = useBookmarkedIds().data;
  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds ?? []), [bookmarkedIds]);
  const posts = useMemo(() => flattenTimeline(timeline.data), [timeline.data]);
  const authorIds = useMemo(() => authorIdsOf(posts), [posts]);
  const followingIds = useFollowingIds(authorIds).data;
  const followingSet = useMemo(() => new Set(followingIds ?? []), [followingIds]);
  const pullToRefresh = usePullToRefresh(() => timeline.refetch());

  return (
    <Screen>
      <View className="gap-3 border-b border-border px-4 py-3">
        <Text className="text-xl font-extrabold text-foreground">ホーム</Text>
        <Button label="投稿を作成" onPress={() => router.push('/compose')} />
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
      <ErrorMessages kind="load" testID="timeline-error" errors={[timeline.error]} />
      <ErrorMessages
        kind="action"
        errors={[
          toggleLike.error,
          toggleRepost.error,
          toggleBookmark.error,
          toggleFollow.error,
          deletePost.error,
        ]}
      />
      <FlashList
        testID="timeline-list"
        data={posts}
        keyExtractor={(post) => post.entryId}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            canDelete={item.authorId === userId && !item.id.startsWith('optimistic-')}
            onDelete={(id) => deletePost.mutate(id)}
            onToggleLike={
              item.id.startsWith('optimistic-')
                ? undefined
                : (postId, liked) => toggleLike.mutate({ postId, liked })
            }
            onToggleRepost={
              item.id.startsWith('optimistic-')
                ? undefined
                : (postId, reposted) => toggleRepost.mutate({ postId, reposted })
            }
            currentUserId={userId}
            bookmarked={bookmarkedSet.has(item.id)}
            onToggleBookmark={
              item.id.startsWith('optimistic-')
                ? undefined
                : (postId, bookmarked) => toggleBookmark.mutate({ postId, bookmarked })
            }
            onPressAuthor={(handle) =>
              router.push({ pathname: '/user/[handle]', params: { handle } })
            }
            following={followingSet.has(item.authorId)}
            onToggleFollow={
              item.authorId === userId || item.id.startsWith('optimistic-')
                ? undefined
                : (targetId, follow) => toggleFollow.mutate({ targetId, follow })
            }
            onPress={
              item.id.startsWith('optimistic-')
                ? undefined
                : (id) => router.push({ pathname: '/post/[id]', params: { id } })
            }
          />
        )}
        onEndReached={() => {
          if (timeline.hasNextPage && !timeline.isFetchingNextPage) void timeline.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshing={pullToRefresh.refreshing}
        onRefresh={pullToRefresh.onRefresh}
        ListFooterComponent={
          timeline.isFetchingNextPage ? (
            <Text className="px-4 py-3 text-center text-muted">読み込み中…</Text>
          ) : null
        }
        ListEmptyComponent={
          <Text className="px-4 py-6 text-center text-muted">
            {timeline.isPending
              ? '読み込み中…'
              : tab === 'following'
                ? 'フォロー中の人の投稿はまだありません'
                : 'まだ投稿がありません'}
          </Text>
        }
      />
    </Screen>
  );
}
