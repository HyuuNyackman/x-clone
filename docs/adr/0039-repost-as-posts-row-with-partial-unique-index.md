# ADR-0039: リポストは posts の行のまま持ち、部分一意インデックスで二重リポストを防ぐ

**Date**: 2026-11-29
**Status**: accepted
**Deciders**: HyuuNyackman (承認)、設計担当のエージェント (提案)

## Context

XCL-144 で、リポストの作り方を決める。`posts` には `repost_of` の列があり ([ADR-0019](0019-posts-table-and-rls.md))、リポストは本文が空、元が消えると連鎖削除される。ただし、同じ人が同じ投稿を何度でもリポストでき、リポスト行へのリポスト・引用・リプライも止められない。いいね ([ADR-0022](0022-likes-table-and-counter-trigger.md)) は別テーブルの複合主キーで二重を防いでいる。

## Decision

- リポストは今のまま `posts` の行 (`repost_of` あり、本文は空) で持つ。
- `(author_id, repost_of) where repost_of is not null` の部分一意インデックスで、二重リポストを防ぐ。クライアントは insert の重複 (23505) を成功として扱う。
- 取り消しは、自分のリポスト行の `delete` (既存の `posts_delete_own`)。
- insert 前のトリガーで、`reply_to`・`quote_of`・`repost_of` の参照先がリポスト行なら拒否する。
- リポスト数は `posts.repost_count` をトリガーで更新し、`posts_insert_own` に `repost_count = 0` を足す (いいねと同じ)。

## Alternatives Considered

### Alternative 1: `reposts (user_id, post_id)` テーブルを別に作り、`repost_of` を使わない

- **Pros**: いいねと同じ形で、複合主キーで二重を防げる。`posts` の行が本文のある投稿だけになる。
- **Cons**: タイムラインで投稿とリポストを時刻順に混ぜるのに `union all` が要り、keyset のカーソルが 2 種類の行にまたがる。`repost_of` の列と `posts_single_kind`・`posts_body_required` の決まりが使われなくなる。
- **Why not**: リポストは「タイムラインの 1 行」なので、`posts` の行のほうが並びとカーソルを 1 つの表で扱える。二重の防止は部分一意インデックスで足りる。

### Alternative 2: `security definer` の RPC (`repost_post` / `unrepost_post`) だけで作らせる

- **Pros**: 重複やリポストへのリポストを関数の中で判定でき、エラーの文を決められる。
- **Cons**: insert の GRANT は `posts` 全体に付いているので、RPC を通らない insert が残る。結局 DB の制約が要る。
- **Why not**: 制約とトリガーで守れば、RPC を足さなくても API のどの経路でも同じになる。

## Consequences

### Positive

- 二重リポストが DB で起きない。並行して押しても 1 行だけ残る。
- 既存の RLS (`posts_insert_own`・`posts_delete_own`) をそのまま使える。
- 部分一意インデックスが `reposted_by_me` の `exists` にも使える。

### Negative

- `posts` の行に、本文のない行が混ざり続ける。`posts` を読むすべての経路で、リポストを含めるかを意識する。
- 参照先の検査がトリガーなので、エラーは制約違反ではなく `raise` になる (コードを決めて pgTAP で確かめる)。

### Risks

- **既存のデータに重複リポストがあると、インデックスを作れない。** 作る前に、古い方を残して消す。画面がないので、ないはず。
- **トリガーの検査が `posts` の insert ごとに 1 回の主キー検索を足す。** 参照のある行だけ検索するので、普通の投稿には影響しない。
