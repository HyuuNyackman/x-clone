import * as rootLayout from '@/app/_layout';
import * as tabsLayout from '@/app/(tabs)/_layout';
import * as postDetail from '@/app/post/[id]';
import * as userProfile from '@/app/user/[handle]';
import { ErrorBoundary } from '@/components/error-screen';

jest.mock('../../global.css', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

// どの画面で描画の例外が出ても、エラーの画面が出るように、
// ルート全体・タブ・投稿の詳細・ユーザーの画面が ErrorBoundary を export していることを確かめる。
// (子の画面の例外を親のレイアウトが受け止めることは、error-screen.test.tsx で確かめている)
test.each([
  ['ルートのレイアウト', rootLayout],
  ['タブのレイアウト', tabsLayout],
  ['投稿の詳細', postDetail],
  ['ユーザーの画面', userProfile],
])('%s は ErrorBoundary を export する', (_name, route) => {
  expect(route.ErrorBoundary).toBe(ErrorBoundary);
});
