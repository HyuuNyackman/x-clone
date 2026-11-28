import { render, screen, within } from '@testing-library/react-native';

import { ErrorMessages, uniqueMessages } from '@/components/error-messages';

describe('ErrorMessages', () => {
  it('2 つの操作が失敗すると、2 つの文が 1 か所に出る', async () => {
    await render(
      <ErrorMessages
        kind="action"
        errors={[new Error('いいねできませんでした'), null, new Error('削除できませんでした')]}
      />,
    );
    const box = screen.getByTestId('action-errors');
    expect(within(box).getByText('いいねできませんでした')).toBeOnTheScreen();
    expect(within(box).getByText('削除できませんでした')).toBeOnTheScreen();
    expect(screen.getAllByTestId('action-errors')).toHaveLength(1);
  });

  it('失敗がなければ、何も出ない', async () => {
    await render(<ErrorMessages kind="action" errors={[null, undefined, false]} />);
    expect(screen.queryByTestId('action-errors')).not.toBeOnTheScreen();
    expect(screen.toJSON()).toBeNull();
  });

  it('同じ失敗の文は、重ねて出さない', async () => {
    await render(
      <ErrorMessages
        kind="action"
        errors={[new Error('通信できませんでした'), new Error('通信できませんでした')]}
      />,
    );
    expect(screen.getAllByText('通信できませんでした')).toHaveLength(1);
  });

  it('操作の失敗には見出しが付き、読み込みの失敗には付かない', async () => {
    await render(
      <>
        <ErrorMessages kind="load" errors={[new Error('一覧を読み込めませんでした')]} />
        <ErrorMessages kind="action" errors={[new Error('いいねできませんでした')]} />
      </>,
    );
    const load = screen.getByTestId('load-errors');
    const action = screen.getByTestId('action-errors');
    expect(within(load).getByText('一覧を読み込めませんでした')).toBeOnTheScreen();
    expect(within(load).queryByText('操作できませんでした')).not.toBeOnTheScreen();
    expect(within(action).getByText('操作できませんでした')).toBeOnTheScreen();
  });

  it('testID を渡すと、それを使う', async () => {
    await render(<ErrorMessages kind="load" errors={['失敗']} testID="timeline-error" />);
    expect(screen.getByTestId('timeline-error')).toHaveTextContent('失敗');
  });
});

describe('uniqueMessages', () => {
  it('空の文を外し、出た順に 1 つずつ残す', () => {
    expect(uniqueMessages(['b', null, { message: 'a' }, '', 'b', undefined, false])).toEqual([
      'b',
      'a',
    ]);
  });
});
