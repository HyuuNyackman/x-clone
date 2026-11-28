import { expect, test, type Page } from '@playwright/test';

import { PASSWORD, setupProfile, signUpOnly, uniqueEmail, uniqueHandle } from './helpers';

// サインアップして、初回のプロフィール設定まで済ませ、ホームに入る。
async function signUp(page: Page, email: string) {
  await signUpOnly(page, email);
  await setupProfile(page, uniqueHandle(), 'E2E User');
}

// ホームに入り、タイムラインの読み込みが失敗せずに終わったことを確かめる。
// タイムラインは Supabase から読むので、ローカルの Supabase に接続できていることの確認も兼ねる。
async function expectHomeLoaded(page: Page) {
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole('button', { name: '投稿を作成' })).toBeVisible();
  // 読み込みが終わると、投稿のカード (いいねのボタン) か、空の表示の文が出る。
  await expect(
    page
      .getByRole('button', { name: /^いいね/ })
      .or(page.getByText('まだ投稿がありません'))
      .first(),
  ).toBeVisible();
  await expect(page.getByTestId('timeline-error')).toHaveCount(0);
}

// ログアウトを押し、出た確認に答える。別のダイアログを誤って受けないよう、文にログアウトを含むものだけ受ける。
async function pressSignOut(page: Page, answer: 'accept' | 'dismiss' = 'accept') {
  let message = '';
  page.once('dialog', async (dialog) => {
    message = dialog.message();
    if (answer === 'accept' && message.includes('ログアウト')) await dialog.accept();
    else await dialog.dismiss();
  });
  await page.getByRole('button', { name: 'ログアウト' }).click();
  await expect.poll(() => message).toContain('ログアウト');
}

async function signOut(page: Page) {
  await page.getByRole('tab', { name: '設定', exact: true }).click();
  await pressSignOut(page);
}

test('未ログインで開くと、ログイン画面に移る', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: 'ログイン' })).toBeVisible();
});

test('サインアップすると、ホームに入れて、タイムラインを読める', async ({ page }) => {
  await signUp(page, uniqueEmail());
  await expectHomeLoaded(page);
});

test('ログアウトすると、ログイン画面に戻る', async ({ page }) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await expect(page).toHaveURL(/\/home$/);

  await page.getByRole('tab', { name: '設定', exact: true }).click();
  await expect(page.getByText(email)).toBeVisible();
  await pressSignOut(page);
  await expect(page).toHaveURL(/\/login$/);
});

test('ログアウトの確認でキャンセルすると、ログインしたまま設定画面に残る', async ({ page }) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await expect(page).toHaveURL(/\/home$/);

  await page.getByRole('tab', { name: '設定', exact: true }).click();
  await pressSignOut(page, 'dismiss');
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByText(email)).toBeVisible();
});

test('ログアウトした後に、ブラウザの「戻る」でホームに戻れない', async ({ page }) => {
  await signUp(page, uniqueEmail());
  await expectHomeLoaded(page);
  await signOut(page);
  await expect(page).toHaveURL(/\/login$/);

  await page.goBack();

  // 戻った先がログインが要らない画面 (ログイン / サインアップ) のままで、ホームは見えない。
  await expect(page).toHaveURL(/\/(login|signup)$/);
  await expect(page.getByRole('button', { name: '投稿を作成' })).toHaveCount(0);
});

test('作ったアカウントで、ログインし直せる', async ({ page }) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await expect(page).toHaveURL(/\/home$/);
  await signOut(page);
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('メールアドレス').fill(email);
  await page.getByLabel('パスワード', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'ログイン' }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test('ログイン済みなら、再読み込みしてもログインが保たれる', async ({ page }) => {
  await signUp(page, uniqueEmail());
  await expect(page).toHaveURL(/\/home$/);
  await page.reload();
  await expect(page).toHaveURL(/\/home$/);
});

test('パスワードが違うと、ログインできずエラーが出る', async ({ page }) => {
  const email = uniqueEmail();
  await signUp(page, email);
  await expect(page).toHaveURL(/\/home$/);
  await signOut(page);

  await page.getByLabel('メールアドレス').fill(email);
  await page.getByLabel('パスワード', { exact: true }).fill('wrong-password-999');
  await page.getByRole('button', { name: 'ログイン' }).click();
  await expect(page.getByText('メールアドレスまたはパスワードが正しくありません')).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test('サインアップで、パスワードが一致しないとエラーが出る', async ({ page }) => {
  await page.goto('/signup');
  await page.getByLabel('メールアドレス').fill(uniqueEmail());
  await page.getByLabel('パスワード (8文字以上)').fill(PASSWORD);
  await page.getByLabel('パスワード (確認)').fill('different-password');
  await page.getByRole('button', { name: '登録する' }).click();
  await expect(page.getByText('パスワードが一致しません')).toBeVisible();
  await expect(page).toHaveURL(/\/signup$/);
});
