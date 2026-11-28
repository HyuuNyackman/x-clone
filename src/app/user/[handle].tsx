import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Text, View } from 'react-native';

import { BackButton } from '@/components/back-button';
import { ErrorMessages } from '@/components/error-messages';
import { Screen } from '@/components/screen';
import { useAuthStore } from '@/features/auth/auth-store';
import { PostCard } from '@/features/posts/post-card';
import {
  flattenTimeline,
  useBookmarkedIds,
  useFollowingIds,
  useToggleBookmark,
  useToggleFollow,
  useToggleLike,
  useToggleRepost,
  useUserPosts,
} from '@/features/posts/use-posts';
import { ProfileHeader } from '@/features/profile/profile-header';
import { useFollowCounts, useProfileByHandle } from '@/features/profile/use-profile';
import { usePullToRefresh } from '@/lib/use-pull-to-refresh';

// 描画で例外が出たら、白い画面の代わりにエラーの画面を出す。
export { ErrorBoundary } from '@/components/error-screen';

const noop = () => {};

// 他ユーザーのプロフィール画面。handle で開く。自分の handle は、プロフィールのタブに移す。
export default function UserProfileScreen() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const myId = useAuthStore((state) => state.session?.user.id);
  const profile = useProfileByHandle(handle);
  const user = profile.data ?? undefined;
  const counts = useFollowCounts(user?.id);
  const posts = useUserPosts(user?.id);
  const profileIds = useMemo(() => (user ? [user.id] : []), [user]);
  const followingIds = useFollowingIds(profileIds).data;
  const toggleFollow = useToggleFollow();
  const toggleLike = useToggleLike();
  const toggleRepost = useToggleRepost();
  const toggleBookmark = useToggleBookmark();
  const bookmarkedIds = useBookmarkedIds().data;
  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds ?? []), [bookmarkedIds]);
  const following = useMemo(
    () => (user ? (followingIds ?? []).includes(user.id) : false),
    [followingIds, user],
  );
  const isMe = user !== undefined && user.id === myId;
  // 引っぱって更新したときは、プロフィール・フォロー数・投稿の一覧をまとめて読み直す。
  const pullToRefresh = usePullToRefresh(() =>
    Promise.all([profile.refetch(), counts.refetch(), posts.refetch()]),
  );

  if (isMe) return <Redirect href="/profile" />;

  const header = (
    <View>
      {user ? (
        <ProfileHeader
          profile={user}
          counts={counts.data}
          action={{
            kind: 'follow',
            following,
            onToggle: (follow) => toggleFollow.mutate({ targetId: user.id, follow }),
          }}
        />
      ) : null}
      {!user && !profile.isPending && !profile.isError ? (
        <Text className="px-4 py-6 text-center text-muted">ユーザーが見つかりません</Text>
      ) : null}
      <ErrorMessages kind="load" errors={[profile.error, counts.error, posts.error]} />
      <ErrorMessages
        kind="action"
        errors={[toggleFollow.error, toggleLike.error, toggleBookmark.error]}
      />
      {user ? (
        <View accessibilityRole="tablist" className="flex-row border-b border-border">
          <View
            accessibilityRole="tab"
            accessibilityLabel="投稿"
            accessibilityState={{ selected: true }}
            className="flex-1 items-center py-3"
          >
            <Text className="font-bold text-foreground">投稿</Text>
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen>
      <View className="flex-row items-center gap-3 border-b border-border px-4 py-3">
        <BackButton />
        <Text className="text-xl font-extrabold text-foreground">プロフィール</Text>
      </View>
      <FlatList
        testID="user-posts"
        data={flattenTimeline(posts.data)}
        keyExtractor={(item) => item.entryId}
        ListHeaderComponent={header}
        onEndReached={() => {
          if (posts.hasNextPage && !posts.isFetchingNextPage) void posts.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshing={pullToRefresh.refreshing}
        onRefresh={pullToRefresh.onRefresh}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            canDelete={false}
            onDelete={noop}
            onToggleLike={(postId, liked) => toggleLike.mutate({ postId, liked })}
            onToggleRepost={(postId, reposted) => toggleRepost.mutate({ postId, reposted })}
            currentUserId={myId}
            bookmarked={bookmarkedSet.has(item.id)}
            onToggleBookmark={
              myId
                ? (postId, bookmarked) => toggleBookmark.mutate({ postId, bookmarked })
                : undefined
            }
            onPress={(id) => router.push({ pathname: '/post/[id]', params: { id } })}
          />
        )}
        ListEmptyComponent={
          user ? (
            <Text className="px-4 py-6 text-center text-muted">
              {posts.isPending ? '読み込み中…' : 'まだ投稿がありません'}
            </Text>
          ) : undefined
        }
      />
    </Screen>
  );
}
