import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { FlatList, Text, View } from 'react-native';

import { BackButton } from '@/components/back-button';
import { Button } from '@/components/button';
import { ErrorMessages } from '@/components/error-messages';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { useAuthStore } from '@/features/auth/auth-store';
import { PostCard } from '@/features/posts/post-card';
import { POST_MAX_LENGTH, postSchema, type PostValues } from '@/features/posts/schemas';
import {
  flattenTimeline,
  useBookmarkedIds,
  usePost,
  useReplies,
  useReplyToPost,
  useToggleBookmark,
  useToggleLike,
  useToggleRepost,
} from '@/features/posts/use-posts';

// 描画で例外が出たら、白い画面の代わりにエラーの画面を出す。
export { ErrorBoundary } from '@/components/error-screen';

const noop = () => {};

// 投稿詳細画面。元の投稿とリプライ一覧を出し、ここからリプライできる。
export default function PostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const post = usePost(id);
  const replies = useReplies(id);
  const reply = useReplyToPost(id);
  const toggleLike = useToggleLike();
  const toggleRepost = useToggleRepost();
  const onToggleLike = (postId: string, liked: boolean) => toggleLike.mutate({ postId, liked });
  const onToggleRepost = (postId: string, reposted: boolean) =>
    toggleRepost.mutate({ postId, reposted });
  const userId = useAuthStore((state) => state.session?.user.id);
  const toggleBookmark = useToggleBookmark();
  const bookmarkedIds = useBookmarkedIds().data;
  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds ?? []), [bookmarkedIds]);
  // 未ログインではブックマークのボタンを出さない。
  const onToggleBookmark = userId
    ? (postId: string, bookmarked: boolean) => toggleBookmark.mutate({ postId, bookmarked })
    : undefined;
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, reset } = useForm<PostValues>({
    resolver: zodResolver(postSchema),
    defaultValues: { body: '' },
  });
  const body = useWatch({ control, name: 'body' });
  const remaining = POST_MAX_LENGTH - body.length;
  const canSubmit = body.trim().length > 0 && remaining >= 0;

  const onSubmit = handleSubmit(async ({ body: text }) => {
    setError(null);
    try {
      await reply.mutateAsync(text);
      reset({ body: '' });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  });

  const header = (
    <View>
      {post.data ? (
        <PostCard
          post={post.data}
          canDelete={false}
          onDelete={noop}
          onToggleLike={onToggleLike}
          onToggleRepost={onToggleRepost}
          currentUserId={userId}
          bookmarked={bookmarkedSet.has(post.data.id)}
          onToggleBookmark={onToggleBookmark}
        />
      ) : null}
      {!post.data && !post.isPending && !post.isError ? (
        <Text className="px-4 py-6 text-center text-muted">投稿が見つかりません</Text>
      ) : null}
      <ErrorMessages kind="load" errors={[post.error, replies.error]} />
      <ErrorMessages
        kind="action"
        errors={[toggleLike.error, toggleRepost.error, toggleBookmark.error]}
      />
      {post.data ? (
        <View className="gap-3 border-b border-border px-4 py-3">
          <TextField control={control} name="body" label="返信" multiline />
          <Text
            accessibilityLabel="返信の残り文字数"
            className={`text-right text-sm ${remaining < 0 ? 'text-danger' : 'text-muted'}`}
          >
            {remaining}
          </Text>
          {error ? <Text className="text-sm text-danger">{error}</Text> : null}
          <Button label="返信する" onPress={onSubmit} disabled={!canSubmit || reply.isPending} />
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen>
      <View className="flex-row items-center gap-3 border-b border-border px-4 py-3">
        <BackButton />
        <Text className="text-xl font-extrabold text-foreground">投稿</Text>
      </View>
      <FlatList
        data={flattenTimeline(replies.data)}
        keyExtractor={(item) => item.entryId}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        onEndReached={() => {
          if (replies.hasNextPage && !replies.isFetchingNextPage) void replies.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            canDelete={false}
            onDelete={noop}
            onToggleLike={item.id.startsWith('optimistic-') ? undefined : onToggleLike}
            onToggleRepost={item.id.startsWith('optimistic-') ? undefined : onToggleRepost}
            currentUserId={userId}
            bookmarked={bookmarkedSet.has(item.id)}
            onToggleBookmark={item.id.startsWith('optimistic-') ? undefined : onToggleBookmark}
            onPress={
              item.id.startsWith('optimistic-')
                ? undefined
                : (replyId) => router.push({ pathname: '/post/[id]', params: { id: replyId } })
            }
          />
        )}
        ListEmptyComponent={
          post.data ? (
            <Text className="px-4 py-6 text-center text-muted">
              {replies.isPending ? '読み込み中…' : 'まだリプライがありません'}
            </Text>
          ) : undefined
        }
      />
    </Screen>
  );
}
