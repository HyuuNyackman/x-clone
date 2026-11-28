import { router } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { useAuthStore } from '@/features/auth/auth-store';
import { useFollowingIds, useToggleFollow } from '@/features/posts/use-posts';
import { FollowUserRow } from '@/features/profile/follow-user-row';
import type { FollowListKind } from '@/features/profile/profile-api';
import {
  flattenFollowList,
  useFollowCounts,
  useFollowList,
  useProfileByHandle,
} from '@/features/profile/use-profile';

const TABS: { kind: FollowListKind; label: string }[] = [
  { kind: 'following', label: 'フォロー中' },
  { kind: 'followers', label: 'フォロワー' },
];

const EMPTY: Record<FollowListKind, string> = {
  following: 'まだ誰もフォローしていません',
  followers: 'まだフォロワーがいません',
};

// フォロー中・フォロワーの一覧の画面。/user/[handle]/following と /user/[handle]/followers で使う。
export function FollowListScreen({ handle, kind }: { handle: string; kind: FollowListKind }) {
  const myId = useAuthStore((state) => state.session?.user.id);
  const profile = useProfileByHandle(handle);
  const user = profile.data ?? undefined;
  const counts = useFollowCounts(user?.id);
  const list = useFollowList(kind, user?.id);
  const users = useMemo(() => flattenFollowList(list.data), [list.data]);
  const userIds = useMemo(() => users.map((u) => u.id), [users]);
  const followingIds = useFollowingIds(userIds).data;
  const followingSet = useMemo(() => new Set(followingIds ?? []), [followingIds]);
  const toggleFollow = useToggleFollow();

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const switchTo = (next: FollowListKind) =>
    router.replace({
      pathname: next === 'following' ? '/user/[handle]/following' : '/user/[handle]/followers',
      params: { handle },
    });

  const header = (
    <View>
      {profile.isError ? (
        <Text className="px-4 py-3 text-sm text-danger">{profile.error.message}</Text>
      ) : null}
      {list.isError ? (
        <Text className="px-4 py-3 text-sm text-danger">{list.error.message}</Text>
      ) : null}
      {toggleFollow.isError ? (
        <Text className="px-4 py-3 text-sm text-danger">{toggleFollow.error.message}</Text>
      ) : null}
    </View>
  );

  return (
    <Screen>
      <View className="flex-row items-center gap-3 border-b border-border px-4 py-3">
        <Button label="戻る" variant="outline" onPress={back} />
        <View className="flex-1">
          <Text className="text-xl font-extrabold text-foreground" numberOfLines={1}>
            {user?.displayName ?? `@${handle}`}
          </Text>
          {user ? <Text className="text-sm text-muted">@{user.handle}</Text> : null}
        </View>
      </View>
      <View accessibilityRole="tablist" className="flex-row border-b border-border">
        {TABS.map((tab) => {
          const selected = tab.kind === kind;
          const count = counts.data?.[tab.kind];
          return (
            <Pressable
              key={tab.kind}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected }}
              onPress={() => (selected ? undefined : switchTo(tab.kind))}
              className={`flex-1 items-center py-3 ${selected ? 'border-b-2 border-primary' : ''}`}
            >
              <Text className={selected ? 'font-bold text-foreground' : 'text-muted'}>
                {count ?? '-'} {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {!user && !profile.isPending && !profile.isError ? (
        <Text className="px-4 py-6 text-center text-muted">ユーザーが見つかりません</Text>
      ) : (
        <FlatList
          testID="follow-list"
          data={users}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={header}
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          renderItem={({ item }) => (
            <FollowUserRow
              user={item}
              following={item.id === myId ? undefined : followingSet.has(item.id)}
              onToggleFollow={(targetId, follow) => toggleFollow.mutate({ targetId, follow })}
              onPress={(h) => router.push({ pathname: '/user/[handle]', params: { handle: h } })}
            />
          )}
          ListEmptyComponent={
            list.isPending ? (
              <ActivityIndicator className="py-6" />
            ) : list.isError ? undefined : (
              <Text className="px-4 py-6 text-center text-muted">{EMPTY[kind]}</Text>
            )
          }
          ListFooterComponent={
            list.isFetchingNextPage ? <ActivityIndicator className="py-4" /> : undefined
          }
        />
      )}
    </Screen>
  );
}
