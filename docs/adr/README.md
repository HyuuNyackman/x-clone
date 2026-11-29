# Architecture Decision Records

設計上の判断と、その理由を残す場所。1ファイル1決定で書く。
書式と手順は、APM で取り込んだ外部スキル `adr` ([linuxfoundation/crowd.dev](https://github.com/linuxfoundation/crowd.dev/tree/main/.claude/skills/adr)) に従う。本文は日本語で書く。

## 更新のルール

ADR は「その時点で、なぜそう決めたか」の記録なので、判断の本文は書き換えない。

- 判断が変わったとき: 新しい ADR を足し、古い ADR の変わった箇所に、短い注記を足す。例: `(変更: ... は [ADR-00XX](00XX-....md) で変えた。)`
- 判断が丸ごと置き換わったとき: 古い ADR の Status を `superseded by ADR-00XX` にし、新しい ADR の Context から古い方を参照する。
- 直してよいもの: 誤字、リンク切れ、事実の誤り。判断の中身は変えない。

| ADR                                                                | Title                                                                                                       | Status     | Date       |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ---------- | ---------- |
| [0001](0001-adr-in-repo.md)                                        | 判断記録を ADR としてリポジトリ内に置く                                                                     | accepted   | 2026-11-23 |
| [0002](0002-lint-format-typecheck-ci.md)                           | lint・format・typecheck を CI で検査する                                                                    | accepted   | 2026-11-23 |
| [0003](0003-claude-actions-guardrails.md)                          | Claude Code Actions の実行条件を絞る                                                                        | accepted   | 2026-11-23 |
| [0004](0004-claude-actions-follow-repo-rules.md)                   | Claude Code Actions にブランチ名と PR 作成の規約を守らせる                                                  | accepted   | 2026-11-23 |
| [0005](0005-cloudflare-deploy-method.md)                           | Web 版を Cloudflare Workers の静的アセットに GitHub Actions からデプロイする                                | accepted   | 2026-11-23 |
| [0006](0006-nativewind-v4-and-src-layout.md)                       | スタイリングは NativeWind v4 (Tailwind CSS 3) を使い、コードは `src/` 配下に置く                            | accepted   | 2026-11-23 |
| [0007](0007-state-management-tanstack-query-and-zustand.md)        | サーバー状態は TanStack Query、クライアント状態は Zustand で持つ                                            | accepted   | 2026-11-23 |
| [0008](0008-pr-preview-and-reusable-workflows.md)                  | develop 向けの PR を Cloudflare Workers Previews で公開し、CI を入口の1ファイルと再利用ワークフローに分ける | accepted   | 2026-11-23 |
| [0009](0009-claude-actions-file-tech-debt-as-github-issues.md)     | CI の Claude は技術負債を GitHub Issue として切り、Linear の同期で取り込む                                  | deprecated | 2026-11-23 |
| [0010](0010-supabase-client-and-session-storage.md)                | Supabase クライアントはアプリ内で anon キーだけを使い、セッションは AsyncStorage に保存する                 | accepted   | 2026-11-23 |
| [0011](0011-supabase-migrations-via-cli-and-ci.md)                 | Supabase のスキーマ変更はマイグレーションファイルで管理し、develop へのマージで CI が自動適用する           | accepted   | 2026-11-24 |
| [0012](0012-profiles-rls-and-signup-trigger.md)                    | profiles は列単位の GRANT と RLS で守り、サインアップ時にトリガーで自動作成する                             | accepted   | 2026-11-24 |
| [0013](0013-claude-actions-use-action-created-branch.md)           | CI の Claude は action が作った claude/ ブランチで作業する                                                  | deprecated | 2026-11-24 |
| [0014](0014-auth-session-store-and-route-guard.md)                 | 認証はメール + パスワードにし、セッションを Zustand で持って Stack.Protected でガードする                   | accepted   | 2026-11-24 |
| [0015](0015-production-deploy-only-from-main.md)                   | 本番への反映は main への push だけで行い、develop は統合の場にする                                          | accepted   | 2026-11-24 |
| [0016](0016-automated-pipeline-from-linear-to-merge.md)            | Linear の Issue から develop へのマージまでを自動で進める                                                   | accepted   | 2026-11-24 |
| [0017](0017-run-e2e-locally-with-playwright-install-deps.md)       | E2E のローカル実行は、依存ライブラリを入れて Playwright をそのまま動かす                                    | accepted   | 2026-11-24 |
| [0019](0019-posts-table-and-rls.md)                                | posts は uuid 主キーと本人限定の insert / delete で作り、投稿の種類は列の制約で表す                         | accepted   | 2026-11-24 |
| [0020](0020-compose-modal-and-optimistic-timeline.md)              | 投稿作成はモーダル画面にし、タイムラインは TanStack Query の楽観的更新で反映する                            | accepted   | 2026-11-24 |
| [0021](0021-timeline-rpc-keyset-pagination.md)                     | タイムラインは security invoker の RPC と (created_at, id) のカーソルで返す                                 | accepted   | 2026-11-24 |
| [0022](0022-likes-table-and-counter-trigger.md)                    | いいねは複合主キーの likes と、トリガーで更新する posts.like_count で持つ                                   | accepted   | 2026-11-24 |
| [0024](0024-storage-buckets-and-folder-policies.md)                | 画像は公開バケットを用途別に分け、自分のフォルダだけに書き込ませる                                          | accepted   | 2026-11-24 |
| [0026](0026-post-detail-and-reply-counter.md)                      | 投稿詳細は /post/[id] の画面にし、リプライ数は posts.reply_count をトリガーで更新する                       | accepted   | 2026-11-25 |
| [0027](0027-notifications-table-and-triggers.md)                   | 通知は notifications テーブルに持ち、いいね・リプライ・フォローのトリガーだけが作る                         | accepted   | 2026-11-25 |
| [0028](0028-like-button-optimistic-update.md)                      | いいねは楽観的に更新し、いいね済みかは get_timeline と埋め込みで返す                                        | accepted   | 2026-11-25 |
| [0029](0029-following-timeline-via-rpc-flag-and-follow-buttons.md) | 「フォロー中」タブは get_timeline の引数で絞り、フォロー状態は別クエリで持つ                                | accepted   | 2026-11-25 |
| [0030](0030-claude-fix-on-workflow-run.md)                         | CI とレビューの失敗は、workflow_run で別のジョブが起動して直す                                              | deprecated | 2026-11-25 |
| [0031](0031-search-rpc-with-pg-trgm-ilike.md)                      | 検索は pg_trgm の GIN インデックスと ilike の RPC で作る                                                    | accepted   | 2026-11-25 |
| [0032](0032-notifications-realtime-insert-only.md)                 | 通知だけを Realtime で購読し、INSERT を合図に取り直す                                                       | accepted   | 2026-11-25 |
| [0033](0033-client-side-image-compression-and-key-based-urls.md)   | 画像は端末側で縮小・圧縮してアップロードし、表示 URL はキーから組み立てる                                   | accepted   | 2026-11-25 |
| [0034](0034-bookmarks-ids-query-and-list-screen.md)                | ブックマーク済みかは別クエリの id 一覧で持ち、一覧は専用のタブにする                                        | accepted   | 2026-11-26 |
| [0035](0035-move-agent-work-to-orca.md)                            | エージェントの作業を Orca に移し、Actions には検査とマージだけを残す                                        | accepted   | 2026-11-27 |
| [0036](0036-approve-plans-by-linear-project-status.md)             | エージェントの作業は Linear の Project でまとめ、Project の状態で承認する                                   | accepted   | 2026-11-28 |
| [0037](0037-delete-closed-linear-issues-with-ops-bot.md)           | 閉じた Linear の Issue は、Obsidian に残してから Orca の ops の bot が消す                                  | accepted   | 2026-11-28 |
| [0038](0038-plan-in-project-and-create-issues-up-to-limit.md)      | 計画は Project の説明に書き、Issue は決めた件数まで作る                                                     | accepted   | 2026-11-28 |
| [0039](0039-repost-as-posts-row-with-partial-unique-index.md)      | リポストは posts の行のまま持ち、部分一意インデックスで二重リポストを防ぐ                                   | accepted   | 2026-11-29 |
| [0040](0040-timeline-rpc-returns-entries-with-repost-header.md)    | タイムラインの RPC はリポストを「エントリ」として返し、フォロー中とプロフィールにだけ出す                   | accepted   | 2026-11-29 |
| [0041](0041-detect-deleted-quote-with-is-quote-flag.md)            | 元が消えた引用は、作成時に立てる posts.is_quote で見分ける                                                  | accepted   | 2026-11-29 |
| [0042](0042-use-agent-dev-kit-reusable-workflows.md)               | Claude のレビューと自動マージは、agent-dev-kit の再利用ワークフローを SHA で固定して呼ぶ                    | accepted   | 2026-11-29 |
