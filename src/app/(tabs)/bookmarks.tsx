import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { ErrorMessages } from '@/components/error-messages';
import { Screen } from '@/components/screen';
import { PostCard } from '@/features/posts/post-card';
import { flattenTimeline, useBookmarks, useToggleBookmark } from '@/features/posts/use-posts';
import { usePullToRefresh } from '@/lib/use-pull-to-refresh';

// 自分のブックマーク一覧。20 件ずつ読み、末尾までスクロールすると続きを読む。
// 解除すると、取り直しのあとで一覧から消える。
export default function BookmarksScreen() {
  const bookmarks = useBookmarks();
  const toggleBookmark = useToggleBookmark();
  const pullToRefresh = usePullToRefresh(() => bookmarks.refetch());

  return (
    <Screen>
      <View className="border-b border-border px-4 py-3">
        <Text className="text-xl font-extrabold text-foreground">ブックマーク</Text>
      </View>
      <ErrorMessages kind="load" errors={[bookmarks.error]} />
      <ErrorMessages kind="action" errors={[toggleBookmark.error]} />
      <FlashList
        testID="bookmarks-list"
        data={flattenTimeline(bookmarks.data)}
        keyExtractor={(post) => post.entryId}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            canDelete={false}
            onDelete={() => {}}
            bookmarked
            onToggleBookmark={(postId, bookmarked) => toggleBookmark.mutate({ postId, bookmarked })}
            onPressAuthor={(handle) =>
              router.push({ pathname: '/user/[handle]', params: { handle } })
            }
            onPress={(id) => router.push({ pathname: '/post/[id]', params: { id } })}
          />
        )}
        onEndReached={() => {
          if (bookmarks.hasNextPage && !bookmarks.isFetchingNextPage)
            void bookmarks.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshing={pullToRefresh.refreshing}
        onRefresh={pullToRefresh.onRefresh}
        ListFooterComponent={
          bookmarks.isFetchingNextPage ? (
            <Text className="px-4 py-3 text-center text-muted">読み込み中…</Text>
          ) : null
        }
        ListEmptyComponent={
          <Text className="px-4 py-6 text-center text-muted">
            {bookmarks.isPending ? '読み込み中…' : 'ブックマークはまだありません'}
          </Text>
        }
      />
    </Screen>
  );
}
