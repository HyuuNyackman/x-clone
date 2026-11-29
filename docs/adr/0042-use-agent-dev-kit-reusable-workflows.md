# ADR-0042: Claude のレビューと自動マージは、agent-dev-kit の再利用ワークフローを SHA で固定して呼ぶ

**Date**: 2026-11-29
**Status**: accepted
**Deciders**: HyuuNyackman

## Context

Claude のレビュー (`_claude-review.yml`、`.apm/skills/ci-code-review`、`scripts/ci/review-state.mjs`) と自動マージ、`commit-rules`・`pr-rules` を、x-clone がコピーで持っていた。agent-dev-kit が private で、公開の x-clone から呼べなかったため (XCL-123)。コピーはずれ、`commit-rules` は kit と中身が違っていた。x-clone は public なので、コピーしたものは元から公開されていた。kit を public にした。

## Decision

- Claude のレビューと自動マージは、kit の再利用ワークフロー (`agent-claude-review.yml`、`agent-auto-merge.yml`) を、どちらも `ci.yml` のジョブから呼ぶ。変更の有無を調べるアクション (`actions/changed`) も kit のものを使う。
- 呼ぶときは、タグではなく完全なコミット SHA で固定し、版をコメントで書く。
- レビューの手順と判定は、kit の同じコミットから取る (`job.workflow_sha`)。PR の変更で手順と判定を変えられない。これまでの「`develop` から取り出す」はやめる。
- `commit-rules`・`pr-rules` は、kit から APM で入れる。`.apm/skills/` のコピーは消す。
- (追記 2026-11-29、kit v1.5.0) リリース PR の要約 (`agent-release-summary.yml`)、ブランチ保護の適用 (`branch-protection` スキル)、スキルの版の更新の PR (`agent-apm-bump.yml`) も kit のものを使う。x-clone に固有の点は、`.github/release-summary.json` と `.github/branch-protection.json` に置く。Dependabot の PR のうち、アクションの参照だけを変えるものは、kit のレビューのワークフローが成功として扱う。
- (追記 2026-11-29、kit v1.6.0) Cloudflare Workers の Preview・後片付け・本番のデプロイと、Supabase のマイグレーション・DB テスト・ローカルの起動も、kit の技術ごとの部品 (`stacks/`) を使う。マージ後のブランチは、Preview の後片付けの後に kit の `delete-merged-branch` が消す。

## Alternatives Considered

### Alternative 1: コピーを持ち続け、ずれを検出する

- **Pros**: kit を公開しなくてよい。
- **Cons**: ずれを見つける仕組みが要る。公開されている点は変わらない。
- **Why not**: 守るものがないのに、手間だけが残る。

### Alternative 2: 共有するものだけを、別の public のリポジトリに分ける

- **Pros**: kit の残りを private にできる。
- **Cons**: リポジトリが増える。
- **Why not**: kit に、公開して困るものがなかった。

## Consequences

### Positive

- レビューと自動マージの直しが、kit の 1 か所で済む。
- 手順と判定が SHA で固定され、`develop` の中身に左右されない。

### Negative

- kit を更新したら、x-clone の SHA を上げる PR が要る (Dependabot が作る)。
- ワークフローを変える PR なので、その PR では Claude のレビューが動かない。人が見てマージする。

### Risks

- `job.workflow_sha` は新しい context で、actionlint 1.7.12 が知らない。取れないときは、レビューの前に失敗する。
