# ADR-0041: 元が消えた引用は、作成時に立てる posts.is_quote で見分ける

**Date**: 2026-11-29
**Status**: accepted
**Deciders**: HyuuNyackman (承認)、設計担当のエージェント (提案)

## Context

XCL-144 で、引用の表示を決める。`posts.quote_of` は `on delete set null` なので ([ADR-0019](0019-posts-table-and-rls.md))、元の投稿が消えると、引用は普通の投稿と区別できなくなる。画面では「元の投稿は削除されました」と出したい。`posts` には update の GRANT がなく、作成後に行は変わらない。

## Decision

- `posts.is_quote boolean not null default false` を足す。insert 前のトリガーが `quote_of is not null` から立て、クライアントの値は使わない。
- `check (quote_of is null or is_quote)` で、引用なのに `is_quote = false` の行を作らせない。
- `is_quote and quote_of is null` を「元が消えた引用」とする。RPC はこの列を返す。

## Alternatives Considered

### Alternative 1: `quote_of` の FK を外し、元の id を残す

- **Pros**: 列を足さない。元の id が残る。
- **Cons**: 存在しない id を指す行ができ、参照の整合を DB が守らない。存在しない id で引用を作れてしまう。
- **Why not**: 整合を失う代わりに得るものが少ない。

### Alternative 2: 投稿を論理削除 (`deleted_at`) にする

- **Pros**: 引用・リプライ・リポストのすべてで「消えた」を出せる。
- **Cons**: `posts` を読むすべての経路・RLS・カウンタ・連鎖削除 (リポスト、画像) の作り直しになる。
- **Why not**: この Issue の範囲を大きく超える。

### Alternative 3: 生成列 (`generated always as (quote_of is not null)`)

- **Pros**: トリガーが要らない。
- **Cons**: `quote_of` が null になると、生成列も false に戻る。
- **Why not**: 目的 (作成時の状態を残す) を満たさない。

## Consequences

### Positive

- 元が消えた引用を、1 列で確実に見分けられる。
- update の GRANT がないので、作成後に偽れない。

### Negative

- 同じ情報を `quote_of` と `is_quote` の 2 か所で持つ。
- リプライ (`reply_to` も `on delete set null`) は同じ問題が残る (今回は扱わない)。

### Risks

- **既存の引用の行が `is_quote = false` のまま残る。** migration で `quote_of is not null` の行を true に埋めてから `check` を付ける。
