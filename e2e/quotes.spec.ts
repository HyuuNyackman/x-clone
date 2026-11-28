import { expect, test } from '@playwright/test';

import { setupProfile, signUpOnly, uniqueEmail, uniqueHandle } from './helpers';

// 設計メモ 10.3: メニューから引用 → 投稿画面に埋め込み → 送信 → タイムラインに埋め込みつきで出る
// → 元の投稿を消す → 「元の投稿は削除されました」。
test('投稿を引用すると埋め込みつきで出て、元を消すと「元の投稿は削除されました」になる', async ({
  page,
}) => {
  await signUpOnly(page, uniqueEmail());
  await setupProfile(page, uniqueHandle(), 'Quinn');

  const original = `e2e 引用元 ${Date.now()}`;
  await page.getByRole('button', { name: '投稿を作成' }).click();
  await page.getByLabel('本文').fill(original);
  await page.getByRole('button', { name: '投稿する' }).click();
  await expect(page).toHaveURL(/\/home$/);
  const timeline = page.getByTestId('timeline-list');
  await expect(timeline.getByText(original)).toBeVisible();

  // リポストのメニューから「引用」を選ぶ。Web ではメニューが閉じるときに同じ名前のボタンが
  // 二重に見えることがある (XCL-186) ので、見えている方を押す。
  // 「おすすめ」には並行して動く他のテストの投稿も出るので、自分の投稿のカードの中で押す。
  await timeline
    .getByRole('link', { name: /の投稿を開く$/ })
    .filter({ hasText: original })
    .getByRole('button', { name: 'リポストする' })
    .click();
  await page
    .getByLabel('メニューを閉じる')
    .getByRole('button', { name: '引用する' })
    .filter({ visible: true })
    .click();

  // 投稿画面に、元の投稿が埋め込まれて開く。
  await expect(page).toHaveURL(/\/compose\?quote=/);
  await expect(page.getByText('引用して投稿')).toBeVisible();
  await expect(page.getByLabel('引用元の投稿', { exact: true })).toContainText(original);

  const quoteText = `e2e 引用 ${Date.now()}`;
  await page.getByLabel('本文').fill(quoteText);
  await page.getByRole('button', { name: '投稿する' }).click();
  await expect(page).toHaveURL(/\/home$/);

  // タイムラインに、元の投稿を埋め込んだ引用が出る (再読み込みしても残る)。
  await page.reload();
  const embed = timeline
    .getByRole('link', { name: /の投稿を開く$/ })
    .filter({ hasText: quoteText })
    .getByRole('link', { name: '引用元の投稿を開く' });
  await expect(timeline.getByText(quoteText)).toBeVisible();
  await expect(embed).toContainText(original);

  // 埋め込みを押すと、元の投稿の詳細へ移る。
  await embed.click();
  await expect(page).toHaveURL(/\/post\//);
  // 下のホーム画面 (隠れている) にも同じ本文があるので、見えている方で確かめる。
  await expect(page.getByText(original).filter({ visible: true }).first()).toBeVisible();
  await page.goto('/home');

  // 元の投稿を消す (引用の投稿にも元の本文が出るので、引用の本文を含まないカードを選ぶ)。
  page.once('dialog', (dialog) => void dialog.accept());
  await timeline
    .getByRole('link', { name: /の投稿を開く$/ })
    .filter({ hasText: original, hasNotText: quoteText })
    .getByRole('button', { name: '投稿を削除' })
    .click();

  // 引用は残り、「元の投稿は削除されました」と出る。
  const quoteCard = timeline
    .getByRole('link', { name: /の投稿を開く$/ })
    .filter({ hasText: quoteText });
  await expect(quoteCard.getByText('元の投稿は削除されました')).toBeVisible();
  await page.reload();
  await expect(quoteCard.getByText('元の投稿は削除されました')).toBeVisible();
  await expect(timeline.getByText(original)).toHaveCount(0);
});
