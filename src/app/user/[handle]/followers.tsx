import { useLocalSearchParams } from 'expo-router';

import { FollowListScreen } from '@/features/profile/follow-list-screen';

export default function FollowersScreen() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  return <FollowListScreen handle={handle} kind="followers" />;
}
