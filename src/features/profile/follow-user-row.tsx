import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import type { Profile } from '@/features/profile/profile-api';

type FollowUserRowProps = {
  user: Profile;
  // 自分の行ではボタンを出さないので undefined。
  following: boolean | undefined;
  onToggleFollow: (userId: string, follow: boolean) => void;
  onPress: (handle: string) => void;
};

// フォロー中・フォロワーの一覧の 1 行。行を押すとその人のページへ、ボタンでフォロー・解除。
export function FollowUserRow({ user, following, onToggleFollow, onPress }: FollowUserRowProps) {
  return (
    <View className="flex-row items-center gap-3 border-b border-border px-4 py-3">
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${user.displayName} @${user.handle}`}
        onPress={() => onPress(user.handle)}
        className="flex-1 flex-row items-center gap-3 active:opacity-80"
      >
        <Avatar storageKey={user.avatarUrl} name={user.displayName} size={48} />
        <View className="flex-1">
          <Text className="text-base font-bold text-foreground" numberOfLines={1}>
            {user.displayName}
          </Text>
          <Text className="text-sm text-muted" numberOfLines={1}>
            @{user.handle}
          </Text>
        </View>
      </Pressable>
      {following === undefined ? null : (
        <Button
          label={following ? 'フォロー中' : 'フォロー'}
          variant={following ? 'outline' : 'primary'}
          onPress={() => onToggleFollow(user.id, !following)}
        />
      )}
    </View>
  );
}
