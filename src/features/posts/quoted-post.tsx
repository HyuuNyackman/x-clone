import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { PostImages } from '@/features/posts/post-images';
import type { Post } from '@/features/posts/posts-api';
import { isDeletedQuote, QUOTE_DELETED_MESSAGE } from '@/features/posts/quote';

type QuotedPostEmbedProps = {
  quote: NonNullable<Post['quote']>;
  // 渡すと、埋め込みを押して元の投稿を開ける (投稿画面では渡さない)。
  onPress?: (postId: string) => void;
};

// 引用の投稿の中に出す、元の投稿の小さな埋め込み (設計メモ 3.4)。操作のボタンは出さない。
// 埋め込みは 1 段だけ。元の投稿も引用なら、その中の引用は「引用を含む投稿」とだけ出す。
export function QuotedPostEmbed({ quote, onPress }: QuotedPostEmbedProps) {
  if (isDeletedQuote(quote)) {
    return (
      <View
        accessibilityLabel="引用元の投稿"
        className="mt-1 rounded-xl border border-border px-3 py-3"
      >
        <Text className="text-sm text-muted">{QUOTE_DELETED_MESSAGE}</Text>
      </View>
    );
  }

  const content = (
    <View className="mt-1 gap-1 rounded-xl border border-border px-3 py-2">
      <View className="flex-row items-center gap-2">
        <Avatar storageKey={quote.author.avatarUrl} name={quote.author.displayName} size={20} />
        <Text className="flex-1 text-sm font-bold text-foreground" numberOfLines={1}>
          {quote.author.displayName}
          <Text className="font-normal text-muted"> @{quote.author.handle}</Text>
        </Text>
      </View>
      <Text className="text-sm text-foreground" numberOfLines={4}>
        {quote.body}
      </Text>
      <PostImages media={quote.media} />
      {quote.isQuote ? <Text className="text-xs text-muted">引用を含む投稿</Text> : null}
    </View>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel="引用元の投稿">
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="引用元の投稿を開く"
      onPress={() => onPress(quote.id)}
    >
      {content}
    </Pressable>
  );
}
