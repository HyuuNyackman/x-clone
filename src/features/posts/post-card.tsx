import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Icon, type IconName, useIconColors } from '@/components/icon';
import { PostImages } from '@/features/posts/post-images';
import type { Post } from '@/features/posts/posts-api';
import { confirm } from '@/lib/confirm';

type ActionColor = 'like' | 'repost' | 'primary';

type PostActionProps = {
  id: string;
  icon: IconName;
  activeIcon: IconName;
  // 押した状態 (いいね済み・ブックマーク済み) なら、塗りつぶしのアイコンを activeColor の色で出す。
  active: boolean;
  activeColor: ActionColor;
  // 数を出さないもの (ブックマーク) は undefined。
  count?: number;
  accessibilityLabel: string;
  // 無ければ、押せない表示だけにする (返信の数)。
  onPress?: () => void;
};

const activeText: Record<ActionColor, string> = {
  like: 'text-like',
  repost: 'text-repost',
  primary: 'text-primary',
};

// 投稿のカードの下の操作 1 つ分 (アイコンと数)。リポストなどもこの形で足す。
function PostAction({
  icon,
  activeIcon,
  active,
  activeColor,
  count,
  accessibilityLabel,
  onPress,
}: PostActionProps) {
  const colors = useIconColors();
  const body = (
    <View className="flex-row items-center gap-1">
      <Icon
        name={active ? activeIcon : icon}
        color={active ? colors[activeColor] : colors.muted}
        size={18}
      />
      {count !== undefined ? (
        <Text className={`text-sm ${active ? activeText[activeColor] : 'text-muted'}`}>
          {count}
        </Text>
      ) : null}
    </View>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      hitSlop={8}
    >
      {body}
    </Pressable>
  );
}

type PostCardProps = {
  post: Post;
  // 自分の投稿のときだけ、削除ボタンを出す。押すと確認を出し、「削除」を選んだときだけ onDelete を呼ぶ。
  canDelete: boolean;
  onDelete: (postId: string) => void;
  // 渡すと、カードを押して投稿詳細を開ける。
  onPress?: (postId: string) => void;
  // 渡すと、いいねボタンを出す。liked は押した後の状態 (いいね済みなら false = 取り消し)。
  onToggleLike?: (postId: string, liked: boolean) => void;
  // 渡すと、ブックマークボタンを出す。bookmarked は今ブックマーク済みか。onToggleBookmark の第2引数は押した後の状態。
  bookmarked?: boolean;
  onToggleBookmark?: (postId: string, bookmarked: boolean) => void;
  // 渡すと、他人の投稿にフォロー・解除ボタンを出す。following は今フォロー中か。follow は押した後の状態。
  following?: boolean;
  // 渡すと、投稿者の名前を押してプロフィールを開ける。
  onPressAuthor?: (handle: string) => void;
  onToggleFollow?: (authorId: string, follow: boolean) => void;
};

export function PostCard({
  post,
  canDelete,
  onDelete,
  onPress,
  onToggleLike,
  bookmarked = false,
  onToggleBookmark,
  following = false,
  onPressAuthor,
  onToggleFollow,
}: PostCardProps) {
  const handleDelete = async () => {
    const ok = await confirm({
      title: 'この投稿を削除しますか',
      message: '削除すると元に戻せません。',
      confirmLabel: '削除',
      destructive: true,
    });
    if (ok) onDelete(post.id);
  };

  const actions: PostActionProps[] = [
    {
      id: 'reply',
      icon: 'chatbubble-outline',
      activeIcon: 'chatbubble',
      active: false,
      activeColor: 'primary',
      count: post.replyCount,
      accessibilityLabel: 'リプライ数',
    },
  ];
  if (onToggleLike) {
    actions.push({
      id: 'like',
      icon: 'heart-outline',
      activeIcon: 'heart',
      active: post.likedByMe,
      activeColor: 'like',
      count: post.likeCount,
      accessibilityLabel: post.likedByMe ? 'いいねを取り消す' : 'いいね',
      onPress: () => onToggleLike(post.id, !post.likedByMe),
    });
  }
  if (onToggleBookmark) {
    actions.push({
      id: 'bookmark',
      icon: 'bookmark-outline',
      activeIcon: 'bookmark',
      active: bookmarked,
      activeColor: 'primary',
      accessibilityLabel: bookmarked ? 'ブックマークを解除' : 'ブックマーク',
      onPress: () => onToggleBookmark(post.id, !bookmarked),
    });
  }

  const content = (
    <View className="flex-row gap-3 border-b border-border px-4 py-3">
      <Avatar storageKey={post.author.avatarUrl} name={post.author.displayName} size={40} />
      <View className="flex-1 gap-1">
        <View className="flex-row items-center justify-between">
          <Text
            className="flex-1 text-base font-bold text-foreground"
            numberOfLines={1}
            accessibilityRole={onPressAuthor ? 'link' : undefined}
            accessibilityLabel={
              onPressAuthor ? `@${post.author.handle} のプロフィールを開く` : undefined
            }
            onPress={onPressAuthor ? () => onPressAuthor(post.author.handle) : undefined}
          >
            {post.author.displayName}
            <Text className="font-normal text-muted"> @{post.author.handle}</Text>
          </Text>
          {onToggleFollow ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                following
                  ? `@${post.author.handle} のフォローを解除`
                  : `@${post.author.handle} をフォロー`
              }
              accessibilityState={{ selected: following }}
              onPress={() => onToggleFollow(post.authorId, !following)}
              hitSlop={8}
              className="ml-2"
            >
              <Text className={`text-sm ${following ? 'text-muted' : 'font-bold text-primary'}`}>
                {following ? 'フォロー中' : 'フォロー'}
              </Text>
            </Pressable>
          ) : null}
          {canDelete ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="投稿を削除"
              onPress={() => void handleDelete()}
              hitSlop={8}
            >
              <Text className="text-sm text-danger">削除</Text>
            </Pressable>
          ) : null}
        </View>
        <Text className="text-base text-foreground">{post.body}</Text>
        <PostImages media={post.media} />
        <View className="flex-row items-center gap-6">
          {actions.map((action) => (
            <PostAction key={action.id} {...action} />
          ))}
        </View>
      </View>
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${post.author.displayName}の投稿を開く`}
      onPress={() => onPress(post.id)}
    >
      {content}
    </Pressable>
  );
}
