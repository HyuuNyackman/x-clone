// Web 版 (dist/ を配信した画面) を、スマホの幅でスクリーンショットに撮る。
// 前提: ローカルの Supabase に scripts/demo/seed.sh でデータを入れ、そこを向けて pnpm build:web 済みであること。
// 使い方: node scripts/demo/capture.mjs [出力先 (既定: docs/images)]
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { chromium } from '@playwright/test';

const PORT = 4174;
const BASE = `http://127.0.0.1:${PORT}`;
const outDir = path.resolve(process.argv[2] ?? 'docs/images');
const EMAIL = 'demo@example.com';
const PASSWORD = 'demo-password-123';

await mkdir(outDir, { recursive: true });

const server = spawn('npx', ['serve', '-s', 'dist', '-l', String(PORT)], { stdio: 'ignore' });
try {
  for (let i = 0; i < 50; i += 1) {
    try {
      if ((await fetch(BASE)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }

  const browser = await chromium.launch();
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      colorScheme: scheme,
      locale: 'ja-JP',
    });
    const page = await context.newPage();
    const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}-${scheme}.png`) });

    await page.goto(`${BASE}/login`);
    await page.getByLabel('メールアドレス').waitFor();
    await shot('login');
    await page.getByLabel('メールアドレス').fill(EMAIL);
    await page.getByLabel('パスワード').fill(PASSWORD);
    await page.getByRole('button', { name: 'ログイン', exact: true }).click();
    await page.waitForURL(/\/home$/);
    await page.getByText('RLS は').first().waitFor();
    await shot('home');

    await page
      .getByRole('tab', { name: 'フォロー中' })
      .click()
      .catch(() => {});
    await page.waitForTimeout(800);
    await shot('home-following');

    await page.getByText('RLS は').first().click();
    await page.waitForURL(/\/post\//);
    await page.getByText('わかる。ポリシー').locator('visible=true').first().waitFor();
    await shot('post-detail');

    await page.goto(`${BASE}/search`);
    await page.getByLabel('検索キーワード').fill('RLS');
    await page.waitForTimeout(1200);
    await shot('search');

    await page.goto(`${BASE}/notifications`);
    await page.waitForTimeout(1200);
    await shot('notifications');

    await page.goto(`${BASE}/bookmarks`);
    await page.waitForTimeout(1200);
    await shot('bookmarks');

    await page.goto(`${BASE}/profile`);
    await page.waitForTimeout(1200);
    await shot('profile');

    await context.close();
  }
  await browser.close();
} finally {
  server.kill();
}
console.log(`スクリーンショットを ${outDir} に出力しました`);
