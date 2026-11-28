import { router } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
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

  // useDeletePost が楽観的に外すのはタイムラインだけなので、自分の投稿の一覧は消したあとに読み直す。
  const remove = (postId: string) =>
    deletePost.mutate(postId, { onSettled: () => void posts.refetch() });

  const header = (
    <View>
      {me ? (
        <View className="gap-3 border-b border-border px-4 py-4">
          <View className="flex-row items-start justify-between gap-3">
            <Avatar storageKey={me.avatarUrl} name={me.displayName} size={64} />
            <View className="flex-1">
              <Text className="text-2xl font-extrabold text-foreground">{me.displayName}</Text>
              <Text className="text-base text-muted">@{me.handle}</Text>
            </View>
            <Button
              label="プロフィールを編集"
              variant="outline"
              onPress={() => router.push('/profile-edit')}
            />
          </View>
          {me.bio ? <Text className="text-base text-foreground">{me.bio}</Text> : null}
          <View className="flex-row gap-4">
            <Text accessibilityLabel="フォロー数" className="text-sm text-muted">
              <Text className="font-bold text-foreground">{counts.data?.following ?? '-'}</Text>{' '}
              フォロー中
            </Text>
            <Text accessibilityLabel="フォロワー数" className="text-sm text-muted">
              <Text className="font-bold text-foreground">{counts.data?.followers ?? '-'}</Text>{' '}
              フォロワー
            </Text>
          </View>
        </View>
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
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        onEndReached={() => {
          if (posts.hasNextPage && !posts.isFetchingNextPage) void posts.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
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
