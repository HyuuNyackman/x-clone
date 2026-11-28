import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemePreference = 'system' | 'light' | 'dark';

type ThemeState = {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

export const THEME_STORAGE_KEY = 'theme-preference';

// クライアント側だけの状態 (UI の設定) を Zustand で持つ。サーバー由来のデータは TanStack Query に置く。
// 選んだテーマは AsyncStorage に保存する (Web では localStorage になる)。
export function createThemeStore() {
  return create<ThemeState>()(
    persist(
      (set) => ({
        preference: 'system',
        setPreference: (preference) => set({ preference }),
      }),
      {
        name: THEME_STORAGE_KEY,
        storage: createJSONStorage(() => AsyncStorage),
        partialize: (state) => ({ preference: state.preference }),
      },
    ),
  );
}

export const useThemeStore = createThemeStore();

// 保存済みのテーマの読み込みが終わったか。終わるまで画面を出さず、テーマが一瞬切り替わるのを防ぐ。
export function useThemeHydrated() {
  return useSyncExternalStore(
    (onChange) => useThemeStore.persist.onFinishHydration(onChange),
    () => useThemeStore.persist.hasHydrated(),
  );
}
