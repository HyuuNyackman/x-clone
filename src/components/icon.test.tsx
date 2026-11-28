import { render, screen } from '@testing-library/react-native';

import { Icon } from '@/components/icon';

test('名前と色を指定して、アイコンを出す', async () => {
  await render(<Icon name="home" color="#1d9bf0" />);
  expect(screen.getByTestId('icon-home')).toBeOnTheScreen();
});
