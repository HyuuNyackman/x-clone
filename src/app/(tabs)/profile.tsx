import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';

import { Screen } from '@/components/screen';
import { useAuthStore } from '@/features/auth/auth-store';
import { PostCard } from '@/features/posts/post-card';
import {
  flattenTimeline,
  useBookmarkedIds,
  useDeletePost,
  useToggleBookmark,
  useToggleLike,
  useUserPosts,
} from '@/features/posts/use-posts';
import { ProfileHeader } from '@/features/profile/profile-header';
import { useFollowCounts, useProfile } from '@/features/profile/use-profile';

// 自分のプロフィール。他人のプロフィール (/user/[handle]) と同じ並びで、自分の投稿を新しい順に出す。
// 編集は別の画面 (/profile-edit) で行う。
export default function ProfileScreen() {
  const myId = useAuthStore((state) => state.session?.user.id);
  const profile = useProfile();
  const me = profile.data ?? undefined;
  const counts = useFollowCounts(me?.id);
  const posts = useUserPosts(me?.id);
  const postList = useMemo(() => flattenTimeline(posts.data), [posts.data]);
  const toggleLike = useToggleLike();
  const deletePost = useDeletePost();
  const toggleBookmark = useToggleBookmark();
  const bookmarkedIds = useBookmarkedIds().data;
  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds ?? []), [bookmarkedIds]);
  const [refreshing, setRefreshing] = useState(false);

  // 引っぱって更新したときは、プロフィール・フォロー数・投稿の一覧をまとめて読み直す。
  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([profile.refetch(), counts.refetch(), posts.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  // useDeletePost が楽観的に外すのはタイムラインだけなので、自分の投稿の一覧は消したあとに読み直す。
  const remove = (postId: string) =>
    deletePost.mutate(postId, { onSettled: () => void posts.refetch() });

  const header = (
    <View>
      {me ? (
        <ProfileHeader profile={me} counts={counts.data} action={{ kind: 'edit' }} />
      ) : profile.isError ? (
        <Text className="px-4 py-3 text-sm text-danger">{profile.error.message}</Text>
      ) : (
        <ActivityIndicator className="py-6" />
      )}
      {counts.isError ? (
        <Text className="px-4 py-3 text-sm text-danger">{counts.error.message}</Text>
      ) : null}
      {posts.isError ? (
        <Text className="px-4 py-3 text-sm text-danger">{posts.error.message}</Text>
      ) : null}
      {deletePost.isError ? (
        <Text className="px-4 py-3 text-sm text-danger">{deletePost.error.message}</Text>
      ) : null}
      {toggleBookmark.isError ? (
        <Text className="px-4 py-3 text-sm text-danger">{toggleBookmark.error.message}</Text>
      ) : null}
      {me ? (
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
      <View className="border-b border-border px-4 py-3">
        <Text className="text-xl font-extrabold text-foreground">プロフィール</Text>
      </View>
      <FlatList
        testID="profile-posts"
        data={postList}
        keyExtractor={(item) => item.entryId}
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
            canDelete={item.authorId === myId}
            onDelete={remove}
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
          me ? (
            <Text className="px-4 py-6 text-center text-muted">
              {posts.isPending ? '読み込み中…' : 'まだ投稿がありません'}
            </Text>
          ) : undefined
        }
      />
    </Screen>
  );
}
