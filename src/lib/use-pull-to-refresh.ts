import { useState } from 'react';

// 引っぱって更新の、インジケーターの状態と処理をまとめるフック。
// refreshing は、このフックで始めた読み直しの間だけ true になる。
// クエリの isRefetching を使うと、裏の読み直し (画面に戻ったときなど) でもインジケーターが出てしまうため。
// 読み直しの失敗は、各クエリの error として画面に出るので、ここでは捨てる。
export function usePullToRefresh(
  refetch: () => Promise<unknown>,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    if (!enabled) return;
    setRefreshing(true);
    try {
      await refetch();
    } catch {
      // 上のとおり、失敗は各クエリの error で出す。
    } finally {
      setRefreshing(false);
    }
  };

  return { refreshing, onRefresh: () => void onRefresh() };
}
