import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import type { FollowCounts, FollowListKind, Profile } from '@/features/profile/profile-api';

// 見出しの右上のボタン。自分なら編集、他人ならフォロー・解除。
export type ProfileHeaderAction =
  { kind: 'edit' } | { kind: 'follow'; following: boolean; onToggle: (follow: boolean) => void };

type ProfileHeaderProps = {
  profile: Profile;
  counts: FollowCounts | undefined;
  action: ProfileHeaderAction;
};

// フォロー中・フォロワーの一覧を開く。
export function openFollowList(handle: string, kind: FollowListKind) {
  router.push({
    pathname: kind === 'following' ? '/user/[handle]/following' : '/user/[handle]/followers',
    params: { handle },
  });
}

// プロフィールの見出し (アバター・名前・handle・bio・フォロー数)。自分 (/profile) と他人 (/user/[handle]) で共通。
export function ProfileHeader({ profile, counts, action }: ProfileHeaderProps) {
  return (
    <View className="gap-3 border-b border-border px-4 py-4">
      <View className="flex-row items-start justify-between gap-3">
        <Avatar storageKey={profile.avatarUrl} name={profile.displayName} size={64} />
        <View className="flex-1">
          <Text className="text-2xl font-extrabold text-foreground">{profile.displayName}</Text>
          <Text className="text-base text-muted">@{profile.handle}</Text>
        </View>
        {action.kind === 'edit' ? (
          <Button
            label="プロフィールを編集"
            variant="outline"
            onPress={() => router.push('/profile-edit')}
          />
        ) : (
          <Button
            label={action.following ? 'フォロー中' : 'フォロー'}
            variant={action.following ? 'outline' : 'primary'}
            onPress={() => action.onToggle(!action.following)}
          />
        )}
      </View>
      {profile.bio ? <Text className="text-base text-foreground">{profile.bio}</Text> : null}
      <View className="flex-row gap-4">
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="フォロー数"
          onPress={() => openFollowList(profile.handle, 'following')}
        >
          <Text className="text-sm text-muted">
            <Text className="font-bold text-foreground">{counts?.following ?? '-'}</Text> フォロー中
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="フォロワー数"
          onPress={() => openFollowList(profile.handle, 'followers')}
        >
          <Text className="text-sm text-muted">
            <Text className="font-bold text-foreground">{counts?.followers ?? '-'}</Text> フォロワー
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
