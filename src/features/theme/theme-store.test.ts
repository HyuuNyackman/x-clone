import AsyncStorage from '@react-native-async-storage/async-storage';

import { THEME_STORAGE_KEY, createThemeStore } from '@/features/theme/theme-store';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('保存されたテーマがなければ「端末に合わせる」になる', async () => {
  const store = createThemeStore();
  await store.persist.rehydrate();
  expect(store.getState().preference).toBe('system');
});

test('テーマを選んでからストアを作り直すと、選んだテーマが読み込まれる', async () => {
  const first = createThemeStore();
  await first.persist.rehydrate();
  first.getState().setPreference('dark');

  await expect(AsyncStorage.getItem(THEME_STORAGE_KEY)).resolves.toContain('"dark"');

  const second = createThemeStore();
  await second.persist.rehydrate();
  expect(second.getState().preference).toBe('dark');
});
