import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Text, View } from 'react-native';

import { Button } from '@/components/button';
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
  useUserPosts,
} from '@/features/posts/use-posts';
import { ProfileHeader } from '@/features/profile/profile-header';
import { useFollowCounts, useProfileByHandle } from '@/features/profile/use-profile';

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
  const toggleBookmark = useToggleBookmark();
  const bookmarkedIds = useBookmarkedIds().data;
  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds ?? []), [bookmarkedIds]);
  const following = useMemo(
    () => (user ? (followingIds ?? []).includes(user.id) : false),
    [followingIds, user],
  );
  const isMe = user !== undefined && user.id === myId;
  const [refreshing, setRefreshing] = useState(false);

  if (isMe) return <Redirect href="/profile" />;

  // 引っぱって更新したときは、プロフィール・フォロー数・投稿の一覧をまとめて読み直す。
  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([profile.refetch(), counts.refetch(), posts.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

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
      {profile.isError ? (
        <Text className="px-4 py-3 text-sm text-danger">{profile.error.message}</Text>
      ) : null}
      {!user && !profile.isPending && !profile.isError ? (
        <Text className="px-4 py-6 text-center text-muted">ユーザーが見つかりません</Text>
      ) : null}
      {counts.isError ? (
        <Text className="px-4 py-3 text-sm text-danger">{counts.error.message}</Text>
      ) : null}
      {posts.isError ? (
        <Text className="px-4 py-3 text-sm text-danger">{posts.error.message}</Text>
      ) : null}
      {toggleFollow.isError ? (
        <Text className="px-4 py-3 text-sm text-danger">{toggleFollow.error.message}</Text>
      ) : null}
      {toggleBookmark.isError ? (
        <Text className="px-4 py-3 text-sm text-danger">{toggleBookmark.error.message}</Text>
      ) : null}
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
        <Button label="戻る" variant="outline" onPress={back} />
        <Text className="text-xl font-extrabold text-foreground">プロフィール</Text>
      </View>
      <FlatList
        testID="user-posts"
        data={flattenTimeline(posts.data)}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        onEndReached={() => {
          if (posts.hasNextPage && !posts.isFetchingNextPage) void posts.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshing={refreshing}
        onRefresh={() => void refresh()}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            canDelete={false}
            onDelete={noop}
            onToggleLike={(postId, liked) => toggleLike.mutate({ postId, liked })}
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
