import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { BackButton } from '@/components/back-button';

function Detail() {
  return <BackButton />;
}

function Home() {
  return <Text>ホームの画面</Text>;
}

function List() {
  return <Text>一覧の画面</Text>;
}

test('「戻る」の矢印を押すと、前の画面に戻る', async () => {
  await renderRouter({ home: Home, list: List, detail: Detail }, { initialUrl: '/list' });
  router.push('/detail');
  const back = await screen.findByRole('button', { name: '戻る' });
  expect(screen.getByTestId('icon-arrow-back')).toBeTruthy();
  await fireEvent.press(back);
  expect(screen).toHavePathname('/list');
});

test('前の画面が無ければ、ホームに戻る', async () => {
  await renderRouter({ home: Home, detail: Detail }, { initialUrl: '/detail' });
  await fireEvent.press(screen.getByRole('button', { name: '戻る' }));
  expect(screen).toHavePathname('/home');
});
