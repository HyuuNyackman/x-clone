# x-clone

X (旧 Twitter) のクローン。Expo (React Native) で、iOS・Android・Web を 1 つのコードで作り、バックエンドは Supabase を使う。

## 機能

- 認証: メールとパスワードでの登録・ログイン、初回のプロフィール設定
- 投稿: テキストと画像、リプライ、削除。画像は端末側で縮小してアップロードする
- タイムライン: 「おすすめ」と「フォロー中」。無限スクロールと、プルして更新
- いいね、ブックマーク、リポスト、引用
- フォロー、フォロワー・フォロー中の一覧、プロフィールの編集
- 通知: いいね・リプライ・フォロー。Realtime で届く
- 検索: 投稿とユーザー
- ライト / ダークのテーマ

## 画面

ローカルのデモ用データで撮ったスクリーンショット (スマホの幅の Web 版)。撮り方は[下](#スクリーンショットとデモ動画)。

| ホーム                                                            | 投稿の詳細                                                                   | 通知                                                                     | プロフィール                                                               |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| <img src="docs/images/home-light.png" width="200" alt="ホーム" /> | <img src="docs/images/post-detail-light.png" width="200" alt="投稿の詳細" /> | <img src="docs/images/notifications-light.png" width="200" alt="通知" /> | <img src="docs/images/profile-light.png" width="200" alt="プロフィール" /> |

ダークテーマ:

<img src="docs/images/home-dark.png" width="200" alt="ホーム (ダーク)" /> <img src="docs/images/profile-dark.png" width="200" alt="プロフィール (ダーク)" />

[demo.webm](https://github.com/user-attachments/assets/c452e469-bdb6-4919-8702-052c875b47ff)

## 技術構成

| 領域             | 使うもの                                                          |
| ---------------- | ----------------------------------------------------------------- |
| アプリ           | Expo SDK 58、React Native、React 19、TypeScript                   |
| ルーティング     | Expo Router (ファイルベース、`src/app/`)                          |
| スタイル         | NativeWind v4 (Tailwind CSS 3)                                    |
| サーバー状態     | TanStack Query                                                    |
| クライアント状態 | Zustand                                                           |
| フォーム・検証   | React Hook Form、Zod                                              |
| リスト           | FlashList                                                         |
| バックエンド     | Supabase (Postgres、Auth、Storage、Realtime)。データは RLS で守る |
| Web の公開       | Cloudflare Workers (静的アセット)                                 |
| テスト           | Jest + React Native Testing Library、pgTAP、Playwright            |
| CI               | GitHub Actions                                                    |

アプリは Supabase の publishable キーだけを持ち、Postgres の RLS と RPC (security invoker) で、見せてよいデータだけを返す。
判断とその理由は [docs/adr/](docs/adr/README.md) に 1 件ずつ書いてある。

```mermaid
flowchart LR
  subgraph Client["アプリ (Expo)"]
    UI["画面 src/app"] --> Feat["features/* (API・フック)"]
    Feat --> RQ["TanStack Query"]
    Feat --> ZS["Zustand (認証・テーマ)"]
  end
  Feat -->|supabase-js| SB
  subgraph SB["Supabase"]
    Auth["Auth"]
    PG["Postgres + RLS + RPC"]
    ST["Storage"]
    RT["Realtime (通知)"]
  end
  Web["Web 版 (dist/)"] --- CF["Cloudflare Workers"]
```

## ディレクトリ構成

```text
src/
  app/          画面 (Expo Router)。ファイルがそのままルートになるので、ルート以外は置かない
  components/   画面をまたいで使う部品 (Button、Screen、TextField など)
  features/     機能ごとの API・フック・部品 (auth、posts、profile、search、notifications、media、theme)
  lib/          Supabase クライアント、QueryClient、共通のフック
  theme/        デザイントークンとレイアウト
  __tests__/    画面の単体テスト (部品や API のテストは、コードの隣に *.test.ts(x) で置く)
supabase/
  migrations/   スキーマの変更 (SQL)
  tests/        pgTAP のテスト (構造・GRANT・RLS・トリガー)
e2e/            Playwright の E2E (ローカルの Supabase に対して動かす)
public/         Web 版の manifest とアイコン (PWA)
scripts/        CI とローカルの補助スクリプト
docs/           ADR (docs/adr/) と、設計メモ
.github/        CI のワークフロー
```

## セットアップ

必要なもの: Node.js (バージョンは `.node-version`)、pnpm、Docker (ローカルの Supabase を動かすため)、[Supabase CLI](https://github.com/supabase/cli/releases)。

```bash
pnpm install
cp .env.example .env     # 次の「接続先」で値を入れる
pnpm start               # 開発サーバー。w で Web、i / a でシミュレーター
```

### 接続先 (Supabase)

どちらかを選ぶ。

**ローカルの Supabase を使う (おすすめ)**

```bash
supabase start           # 初回は Docker イメージの取得に時間がかかる
supabase status -o env   # API_URL と PUBLISHABLE_KEY を .env に写す
```

`.env` の `EXPO_PUBLIC_SUPABASE_URL` に `API_URL`、`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` に `PUBLISHABLE_KEY` を入れる。`supabase/migrations/` は起動時に適用される。終わったら `supabase stop`。

**自分の Supabase プロジェクトを使う**

ダッシュボードの Project URL と publishable キーを `.env` に入れ、`supabase link --project-ref <ref>` のあと `supabase db push` でスキーマを入れる。

`EXPO_PUBLIC_` で始まる値は、アプリに埋め込まれて公開される。publishable キーだけを入れ、`service_role` キーは入れない。`.env` はコミットしない。

## よく使うコマンド

| コマンド                       | 内容                                            |
| ------------------------------ | ----------------------------------------------- |
| `pnpm start`                   | 開発サーバーを起動する                          |
| `pnpm lint`                    | ESLint                                          |
| `pnpm typecheck`               | 型の検査                                        |
| `pnpm test`                    | 単体テスト (Jest)                               |
| `pnpm format` / `format:check` | Prettier で整える / 検査する                    |
| `supabase test db`             | pgTAP の DB テスト (ローカルの Supabase が要る) |
| `pnpm e2e`                     | E2E (手順は[下](#e2e-をローカルで動かす))       |
| `pnpm build:web`               | Web 版を `dist/` に書き出す                     |
| `pnpm deploy:web`              | ビルドして Cloudflare に手動でデプロイする      |

変更を出す前に、`lint`、`typecheck`、`test`、`format:check` を通す。テーブル・ポリシー・トリガーを変えたら、`supabase/tests/database/` に pgTAP のテストも書く。

## ブランチと CI

- `develop` が統合のブランチ、`main` が本番。本番への反映は `main` への push だけで行う。
- PR には、検査 (lint・型・単体テスト・format)、E2E、DB テストが走り、Web 版の Preview が公開される。
- ワークフローは `.github/workflows/ci.yml` が入口で、中身は `_*.yml` に分けてある。

## iPhone での確認(Web 版 / PWA)

iPhone 実機では Expo Go を使わず、Cloudflare に公開した Web 版を Safari で開いて確認する。
開発サーバーに WSL2 経由でつなぐと届かないことがあるため、公開 URL を基本にする。

### 手動デプロイ

```bash
pnpm install
pnpm exec wrangler login   # 初回のみ。ブラウザで Cloudflare にログインする
pnpm deploy:web            # expo export -p web → wrangler deploy
```

- 出力先は `dist/`。`wrangler.jsonc` の `assets.not_found_handling` で、どの URL でも `index.html` を返す(SPA フォールバック)。
- 公開 URL は `https://x-clone.<アカウントのサブドメイン>.workers.dev`。

### 自動デプロイ

`.github/workflows/ci.yml` が入口で、検査に成功したあと、agent-dev-kit の Cloudflare Workers の再利用ワークフローを呼んで次を行う。

- `main` への push: 本番の URL にデプロイする(`develop` への push では、本番に出ない)
- `develop` 向けと `main` 向けの PR: Preview を公開し、URL を PR にコメントする(PR を閉じると削除する)

使うには、Secrets に `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` を登録する。Preview の URL は公開されている。

判断は [ADR-0005](docs/adr/0005-cloudflare-deploy-method.md)、[ADR-0008](docs/adr/0008-pr-preview-and-reusable-workflows.md)、[ADR-0015](docs/adr/0015-production-deploy-only-from-main.md) を参照。

### ホーム画面に追加する(PWA)

1. iPhone の Safari で公開 URL を開く
2. 共有ボタン →「ホーム画面に追加」
3. ホーム画面のアイコンから起動し、アドレスバーなしで表示されることを確認する

アイコンと manifest は `public/` にある(`apple-touch-icon.png`、`icon-192.png`、`icon-512.png`、`manifest.json`)。

## Supabase のマイグレーション

スキーマの変更は、ダッシュボードで直接行わず、マイグレーションファイルで行う。判断は [ADR-0011](docs/adr/0011-supabase-migrations-via-cli-and-ci.md) を参照。

```bash
supabase migration new <名前>   # supabase/migrations/ に SQL の雛形ができる。SQL を書く
```

- `develop` 向けと `main` 向けの PR: `supabase db push --remote --dry-run` で、適用される予定のマイグレーションを検証する(DB は変えない)
- `main` への push: `supabase db push --remote --yes` で、本番に適用する(`develop` への push では適用しない)
- どちらも、`supabase/migrations/` に変更があるときだけ動く(手動実行は常に動く)
- SQL は、人間がレビューしてからマージする

### 初回のセットアップ(人間が行う)

認証情報は、リポジトリにも会話にも書かず、GitHub Secrets にだけ置く。

1. Supabase CLI を WSL に入れる([リリース](https://github.com/supabase/cli/releases)から `supabase_<バージョン>_linux_amd64.tar.gz` を取り、`supabase` を `~/.local/bin` に置く)。バージョンは `ci.yml` と `_e2e.yml` の `supabase-cli-version` に合わせる。
2. ダッシュボードで、アクセストークンを発行する。対象のプロジェクトだけに絞った scoped token を使う。
3. `supabase login` し、`supabase link --project-ref <ref>` でリンクする。
4. GitHub の Secrets に `SUPABASE_ACCESS_TOKEN`、`SUPABASE_DB_PASSWORD`、`SUPABASE_PROJECT_REF` を登録する。

## E2E をローカルで動かす

E2E は、ローカルの Supabase に繋いだ Web 版を、Playwright (Chromium) で操作する。CI と同じ流れを手元で再現する。判断は [ADR-0017](docs/adr/0017-run-e2e-locally-with-playwright-install-deps.md) を参照。

### 初回だけ

Chromium の起動に必要な共有ライブラリ (`libnspr4` など) を入れる。WSL では入っていないため、入れないと起動に失敗する。sudo が要る。

```bash
pnpm install
pnpm exec playwright install chromium
sudo pnpm exec playwright install-deps chromium
```

### 実行

```bash
# 1. ローカルの Supabase を起動する (Docker が要る)。テストに要らないサービスは除く
supabase start -x studio,functions,realtime,storage,analytics,pooler,mail

# 2. 接続先を環境変数に入れる (Web ビルドが埋め込む)
eval "$(supabase status -o env | grep -E '^(API_URL|PUBLISHABLE_KEY)=' | sed -e 's/^API_URL=/export EXPO_PUBLIC_SUPABASE_URL=/' -e 's/^PUBLISHABLE_KEY=/export EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=/')"

# 3. 接続先がローカルか確かめて、ビルドし、成果物も確かめる
node scripts/e2e/check-local-target.mjs env
pnpm build:web
node scripts/e2e/check-local-target.mjs dist

# 4. 実行する
pnpm e2e
```

- 接続先は、`http://127.0.0.1:<ポート>` か `http://localhost:<ポート>` でなければならない。ガードが、ホスティング版の Supabase に繋がるのを防ぐ。
- 画面を変えたら、手順 3 のビルドからやり直す。`playwright.config.ts` は `dist/` をそのまま配信する。
- 終わったら `supabase stop` で止める。

### 失敗したとき

- レポートを開く: `pnpm exec playwright show-report`
- 失敗したテストの trace を開く: `pnpm exec playwright show-trace test-results/<テスト名>/trace.zip`
- スクリーンショットと動画は `test-results/` に残る。
- CI で失敗したときは、Actions の成果物 `playwright-report` を取り、同じコマンドで開く。

## スクリーンショットとデモ動画

架空のユーザーと投稿 (`supabase/demo/seed.sql`) を、ローカルの Supabase に入れて撮る。本番の Supabase には入れない。

```bash
supabase start -x studio,functions,realtime,storage,analytics,pooler,mail
supabase db reset                 # 空の状態から始める
./scripts/demo/seed.sh            # デモ用のデータを入れる (demo@example.com / demo-password-123)

# E2E と同じ手順で、ローカルを向けた Web 版をビルドする (「E2E をローカルで動かす」の 2〜3)
node scripts/demo/capture.mjs     # docs/images/ に、画面ごとのスクリーンショット (ライト・ダーク)
node scripts/demo/record.mjs      # docs/videos/demo.webm に、操作の録画
```

`docs/videos/` の `.webm` は、GitHub の Issue や PR のコメント欄にドラッグ&ドロップすると、そのまま再生できる形で貼れる。リポジトリには入れない。
