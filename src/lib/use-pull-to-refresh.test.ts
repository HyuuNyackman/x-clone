import { act, renderHook } from '@testing-library/react-native';

import { usePullToRefresh } from '@/lib/use-pull-to-refresh';

describe('usePullToRefresh', () => {
  it('読み直しの間だけ refreshing が true になる', async () => {
    let finish: () => void = () => {};
    const refetch = jest.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { result } = await renderHook(() => usePullToRefresh(refetch));
    expect(result.current.refreshing).toBe(false);

    await act(async () => result.current.onRefresh());
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(result.current.refreshing).toBe(true);

    await act(async () => finish());
    expect(result.current.refreshing).toBe(false);
  });

  it('読み直しが失敗しても、refreshing は false に戻る', async () => {
    const refetch = jest.fn(() => Promise.reject(new Error('失敗')));
    const { result } = await renderHook(() => usePullToRefresh(refetch));
    await act(async () => result.current.onRefresh());
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(result.current.refreshing).toBe(false);
  });

  it('enabled が false なら、読み直さない', async () => {
    const refetch = jest.fn(() => Promise.resolve());
    const { result } = await renderHook(() => usePullToRefresh(refetch, { enabled: false }));
    await act(async () => result.current.onRefresh());
    expect(refetch).not.toHaveBeenCalled();
    expect(result.current.refreshing).toBe(false);
  });
});
