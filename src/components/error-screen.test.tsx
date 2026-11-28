import { fireEvent, screen } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { ErrorBoundary } from '@/components/error-screen';

// 最初の 1 回だけ描画で例外を出す部品。やり直すと、ふつうに描画される。
let shouldThrow = true;
function Broken() {
  if (shouldThrow) throw new Error('描画の失敗');
  return <Text>読み直した画面</Text>;
}

function Home() {
  return <Text>ホームの画面</Text>;
}

beforeEach(() => {
  shouldThrow = true;
  // React が捕まえた例外を console.error に出すので、テストの出力から外す。
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('描画で例外を出す部品を置くと、エラーの画面が出る', async () => {
  await renderRouter(
    { home: Home, broken: { default: Broken, ErrorBoundary } },
    { initialUrl: '/broken' },
  );
  expect(await screen.findByText('画面を表示できませんでした')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'やり直す' })).toBeOnTheScreen();
});

test('「やり直す」を押すと、部品をもう一度描画する', async () => {
  await renderRouter(
    { home: Home, broken: { default: Broken, ErrorBoundary } },
    { initialUrl: '/broken' },
  );
  await screen.findByText('画面を表示できませんでした');
  shouldThrow = false;
  await fireEvent.press(screen.getByRole('button', { name: 'やり直す' }));
  expect(await screen.findByText('読み直した画面')).toBeOnTheScreen();
  expect(screen.queryByText('画面を表示できませんでした')).not.toBeOnTheScreen();
});

test('「戻る」を押すと、前の画面に戻る', async () => {
  await renderRouter(
    { home: Home, broken: { default: Broken, ErrorBoundary } },
    { initialUrl: '/home' },
  );
  router.push('/broken');
  await fireEvent.press(await screen.findByRole('button', { name: '戻る' }));
  expect(screen).toHavePathname('/home');
});

test('親のレイアウトの ErrorBoundary が、子の画面の例外を受け止める', async () => {
  await renderRouter(
    {
      _layout: { default: () => <Stack />, ErrorBoundary },
      home: Home,
      broken: Broken,
    },
    { initialUrl: '/broken' },
  );
  expect(await screen.findByText('画面を表示できませんでした')).toBeOnTheScreen();
});

test('例外が出ない画面には、影響しない', async () => {
  await renderRouter({ home: { default: Home, ErrorBoundary } }, { initialUrl: '/home' });
  expect(await screen.findByText('ホームの画面')).toBeOnTheScreen();
  expect(screen.queryByText('画面を表示できませんでした')).not.toBeOnTheScreen();
});
