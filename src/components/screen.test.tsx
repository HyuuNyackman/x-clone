import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text, useWindowDimensions } from 'react-native';

import { ContentColumn } from '@/components/screen';
import { CONTENT_MAX_WIDTH } from '@/theme/layout';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));

async function renderWithWidth(width: number) {
  jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 });
  await render(
    <ContentColumn>
      <Text>内容</Text>
    </ContentColumn>,
  );
  return StyleSheet.flatten(screen.getByTestId('content-column').props.style);
}

describe('ContentColumn', () => {
  it('画面の幅が 1280px のとき、内容の幅が上限で止まり、中央に寄る', async () => {
    const style = await renderWithWidth(1280);
    expect(style.width).toBe(CONTENT_MAX_WIDTH);
    expect(style.alignSelf).toBe('center');
    expect(screen.getByText('内容')).toBeOnTheScreen();
  });

  it('画面の幅が 390px のとき、内容は横いっぱい', async () => {
    const style = await renderWithWidth(390);
    expect(style.width).toBe(390);
  });
});
