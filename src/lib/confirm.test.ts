import { Alert, Platform } from 'react-native';

import { confirm } from '@/lib/confirm';

type AlertButtons = Parameters<typeof Alert.alert>[2];
type AlertOptions = Parameters<typeof Alert.alert>[3];

const originalOS = Platform.OS;

function setOS(os: typeof Platform.OS) {
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
}

afterEach(() => {
  setOS(originalOS);
  jest.restoreAllMocks();
});

describe('confirm (ネイティブ)', () => {
  beforeEach(() => setOS('ios'));

  function pressButton(label: string) {
    const alert = jest
      .spyOn(Alert, 'alert')
      .mockImplementation((_t, _m, buttons?: AlertButtons) => {
        buttons?.find((b) => b.text === label)?.onPress?.();
      });
    return alert;
  }

  it('確定のボタンを押すと true を返す', async () => {
    const alert = pressButton('削除');
    await expect(
      confirm({ title: 'この投稿を削除しますか', confirmLabel: '削除', destructive: true }),
    ).resolves.toBe(true);
    expect(alert).toHaveBeenCalledWith(
      'この投稿を削除しますか',
      undefined,
      [
        expect.objectContaining({ text: 'キャンセル', style: 'cancel' }),
        expect.objectContaining({ text: '削除', style: 'destructive' }),
      ],
      expect.objectContaining({ cancelable: true }),
    );
  });

  it('キャンセルを押すと false を返す', async () => {
    pressButton('キャンセル');
    await expect(confirm({ title: 't', confirmLabel: '削除' })).resolves.toBe(false);
  });

  it('外側を押して閉じると false を返す', async () => {
    jest
      .spyOn(Alert, 'alert')
      .mockImplementation((_t, _m, _b, options?: AlertOptions) => options?.onDismiss?.());
    await expect(confirm({ title: 't' })).resolves.toBe(false);
  });
});

describe('confirm (Web)', () => {
  // jest-expo のネイティブの環境には window.confirm が無いので、テストの間だけ置く。
  const windowConfirm = jest.fn<boolean, [string?]>();
  beforeEach(() => {
    setOS('web');
    windowConfirm.mockReset();
    Object.defineProperty(window, 'confirm', { value: windowConfirm, configurable: true });
  });

  it('window.confirm で聞き、その答えを返す', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    windowConfirm.mockReturnValue(true);
    await expect(confirm({ title: 'この投稿を削除しますか' })).resolves.toBe(true);
    expect(windowConfirm).toHaveBeenCalledWith('この投稿を削除しますか');
    expect(alert).not.toHaveBeenCalled();
  });

  it('キャンセルなら false を返す', async () => {
    windowConfirm.mockReturnValue(false);
    await expect(confirm({ title: 't', message: 'm' })).resolves.toBe(false);
    expect(windowConfirm).toHaveBeenCalledWith('t\n\nm');
  });
});
