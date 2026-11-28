import { useLocalSearchParams } from 'expo-router';

import { FollowListScreen } from '@/features/profile/follow-list-screen';

export default function FollowingScreen() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  return <FollowListScreen handle={handle} kind="following" />;
}
