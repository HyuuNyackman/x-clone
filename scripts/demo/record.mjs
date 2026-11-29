// Web 版の操作を、スマホの幅で録画する (.webm)。GitHub の Issue や PR には、そのままドラッグ&ドロップで貼れる。
// 前提: scripts/demo/capture.mjs と同じ (ローカルの Supabase にデモ用のデータを入れ、そこを向けて pnpm build:web 済み)。
// 使い方: node scripts/demo/record.mjs [出力先 (既定: docs/videos)]
// 録画は、ブラウザのコンテキストを閉じたときに書き出される。
import { mkdir, rename } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { chromium } from '@playwright/test';

const PORT = 4175;
const BASE = `http://127.0.0.1:${PORT}`;
const outDir = path.resolve(process.argv[2] ?? 'docs/videos');
const EMAIL = 'demo@example.com';
const PASSWORD = 'demo-password-123';
const pause = (page, ms = 1200) => page.waitForTimeout(ms);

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
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    recordVideo: { dir: outDir, size: { width: 390, height: 844 } },
    colorScheme: 'light',
    locale: 'ja-JP',
  });
  const page = await context.newPage();

  await page.goto(`${BASE}/login`);
  await pause(page);
  await page.getByLabel('メールアドレス').fill(EMAIL);
  await page.getByLabel('パスワード').fill(PASSWORD);
  await page.getByRole('button', { name: 'ログイン', exact: true }).click();
  await page.waitForURL(/\/home$/);
  await page.getByText('RLS は').first().waitFor();
  await pause(page);

  // いいねとブックマーク
  await page.getByRole('button', { name: 'いいね', exact: true }).first().click();
  await pause(page, 800);
  await page.getByRole('button', { name: 'ブックマーク', exact: true }).first().click();
  await pause(page);

  // 投稿の詳細と、リプライ
  await page.getByText('RLS は').first().click();
  await page.waitForURL(/\/post\//);
  await pause(page);
  await page.getByLabel('返信', { exact: true }).fill('デモの録画からの返信です。');
  await pause(page, 800);
  await page.getByRole('button', { name: '返信する' }).click();
  await pause(page, 1800);

  // 検索、通知
  await page.goto(`${BASE}/search`);
  await page.getByLabel('検索キーワード').fill('RLS');
  await pause(page, 1800);
  await page.goto(`${BASE}/notifications`);
  await pause(page, 2000);

  const video = page.video();
  await context.close();
  await rename(await video.path(), path.join(outDir, 'demo.webm'));
  await browser.close();
} finally {
  server.kill();
}
console.log(`録画を ${path.join(outDir, 'demo.webm')} に出力しました`);
