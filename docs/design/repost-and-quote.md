# 設計メモ: リポストと引用 (XCL-144)

- 状態: 承認済み (2026-11-29)。9 章の論点も推奨のとおりに決定
- 後の Issue: XCL-175 (リポストの DB) → XCL-176 (RPC をエントリの形に。アプリの型とカーソルも) → XCL-177 (引用の DB)。画面は XCL-147 (リポスト) と XCL-148 (引用)
- 関係する ADR: [ADR-0039](../adr/0039-repost-as-posts-row-with-partial-unique-index.md)、[ADR-0040](../adr/0040-timeline-rpc-returns-entries-with-repost-header.md)、[ADR-0041](../adr/0041-detect-deleted-quote-with-is-quote-flag.md)

## 1. 目的と前提

`posts` には `repost_of` と `quote_of` の列があるが、画面も RPC もない。作る前に、データの持ち方とタイムラインへの出し方を決める。

今の事実 (コードと migration で確かめた):

- `posts_single_kind`: `reply_to`・`quote_of`・`repost_of` は同時に 1 つまで。
- `posts_body_required`: リポストは本文が空文字。それ以外 (引用を含む) は 1 文字以上。
- `repost_of` は `on delete cascade` (元が消えるとリポストも消える)。`quote_of` は `on delete set null` (元が消えても引用は残る)。
- `get_timeline`・`search_posts`・プロフィールの投稿一覧 (`fetchUserPostsPage`) は、`repost_of is null` でリポストを除いている。リプライ数のトリガーは `reply_to` だけを見るので、リポストの影響を受けない。
- 同じ人が同じ投稿を何度でもリポストできる (一意の制約がない)。
- リポスト行・引用・リプライの参照先がリポスト行でもよい (止める仕組みがない)。
- `posts` の select は `authenticated` なら全行が見える。ブロック・ミュート・非公開アカウントはない。
- 削除などの確認は `src/lib/confirm.ts` (XCL-156) で、ネイティブは `Alert.alert`、Web は `window.confirm` の 2 択。リポストのメニューは 3 択 (リポスト・引用・キャンセル) で `window.confirm` では出せないので、自前で作る。

## 2. 決めたこと (要約)

| 論点                       | 決定                                                                                                                | 詳細     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------- |
| 二重リポストの防止         | `posts` の行のまま、`(author_id, repost_of) where repost_of is not null` の部分一意インデックス                     | ADR-0039 |
| リポストの取り消し         | 自分のリポスト行を `delete`。既存の `posts_delete_own` の RLS で足りる                                              | ADR-0039 |
| リポストへのリポスト・引用 | 作らせない。insert 前のトリガーで、参照先がリポスト行なら拒否する (リプライも同じ)                                  | ADR-0039 |
| タイムラインでの出し方     | RPC は「エントリ」(リポスト行か元の投稿) を返し、表示する本文は元の投稿。見出し「○○ さんがリポスト」                | ADR-0040 |
| どのタブに出すか           | 「フォロー中」とプロフィールに出す。「おすすめ」(全員の投稿) と検索には出さない                                     | ADR-0040 |
| リポスト数・リポスト済みか | いいねと同じ形。`posts.repost_count` をトリガーで更新し、RPC が `reposted_by_me` を返す                             | 4.3      |
| 引用の作り方               | 投稿画面を `/compose?quote=<id>` で開き、元の投稿を埋め込んで見せる                                                 | 3.3      |
| 元が消えた引用の見分け方   | `posts.is_quote` を足し、作成時にトリガーが立てる。`is_quote and quote_of is null` なら「元の投稿は削除されました」 | ADR-0041 |
| 通知                       | リポスト (`repost`) と引用 (`quote`) を通知に入れる。自分への操作は通知しない                                       | 4.5      |
| ネイティブモジュール       | 不要。開発ビルドも要らない                                                                                          | 7        |

## 3. 画面とナビゲーション

新しい画面のファイルは増やさない。既存の画面と `PostCard` を広げる。

| 画面                           | ルート                       | 変わること                                                                                       |
| ------------------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------ |
| ホーム (おすすめ / フォロー中) | `/home`                      | カードにリポストのボタンと数。フォロー中ではリポストを見出しつきで出す。引用は元の投稿を埋め込む |
| 投稿詳細                       | `/post/[id]`                 | リポストのボタンと数。引用なら元の投稿を埋め込む                                                 |
| プロフィール (自分・他人)      | `/profile`, `/user/[handle]` | 投稿タブに、その人のリポストを見出しつきで出す                                                   |
| 検索                           | `/search`                    | リポストは出さない (本文が空のため)。引用は埋め込みつきで出す                                    |
| ブックマーク                   | `/bookmarks`                 | 引用の埋め込みとリポストのボタン。リポスト行はブックマークの対象にしない (元の投稿の id を使う)  |
| 投稿 (モーダル)                | `/compose?quote=<id>`        | 引用のとき、本文の下に元の投稿を埋め込みで出す                                                   |
| 通知                           | `/notifications`             | 「○○ さんがあなたの投稿をリポストしました」「○○ さんがあなたの投稿を引用しました」               |

### 3.1 リポストのボタン

- カードの操作の列 (返信・いいね・ブックマーク) に「⟲ 数」を足す。リポスト済みなら色を変える (`accessibilityState.selected`)。
- 押すと、小さなメニューを出す。未リポストなら「リポスト」「引用」「キャンセル」、リポスト済みなら「リポストを取り消す」「引用」「キャンセル」。
- メニューは React Native の `Modal` で作る (Web でも動く)。`Alert` と `ActionSheetIOS` は Web で動かないので使わない。
- アクセシビリティ: ボタンのラベルは「リポストする / リポストを取り消す / 引用する」。メニューの各項目は `accessibilityRole="button"`。

### 3.2 リポストの表示

```
⟲ 山田 さんがリポスト              ← 見出し (押すと山田さんのプロフィール)
[アバター] 佐藤 @sato              ← 元の投稿の投稿者
本文 …
返信 3   ♥ 10   ⟲ 2   ☆
```

- 見出しは、自分のリポストなら「あなたがリポスト」。
- カードを押すと、元の投稿の詳細 (`/post/<元の id>`) を開く。リポスト行の id で詳細を開くことはない。
- 削除ボタンは「元の投稿の作者が自分のとき」だけ出す (元の投稿の削除)。自分のリポストの取り消しはリポストのメニューで行う。
- 同じ投稿が、元の投稿とリポストの両方で 1 画面に出ることがある (重複は消さない。未決事項 9.3)。

### 3.3 引用の作り方

1. リポストのメニューの「引用」を押すと、`router.push({ pathname: '/compose', params: { quote: <元の id> } })`。
2. 投稿画面は `quote` があれば `usePost(quote)` で元の投稿を読み、本文の入力欄の下に埋め込みのカード (押せない、操作ボタンなし) を出す。見出しは「引用して投稿」。
3. 元の投稿が読めない (消えた) ときは、埋め込みの代わりに「元の投稿は削除されました」と出し、送信ボタンを押せなくする。送信の時点で消えていたら、FK の違反 (23503) を「元の投稿は削除されました」として出す。
4. 画像は今の投稿と同じく 4 枚まで付けられる。
5. 送信後は、タイムライン・元の投稿の詳細を取り直す (元の投稿の数は変わらないが、通知と引用一覧のため)。

### 3.4 引用の表示

```
[アバター] 鈴木 @suzuki
引用の本文 …
┌────────────────────────┐
│ 佐藤 @sato · 3時間        │  ← 埋め込み (押すと元の投稿の詳細)
│ 元の本文 (4 行まで) …     │
│ [画像のサムネイル]        │
└────────────────────────┘
```

- 埋め込みは 1 段だけ。元の投稿も引用なら、その中の引用は「引用を含む投稿」とだけ出す。
- 元の投稿が消えた引用 (`is_quote and quote_of is null`) は、枠の中に「元の投稿は削除されました」と出す。

## 4. データモデル

migration はまだ書かない。ここでは、XCL-175・XCL-176・XCL-177 で書く migration の中身を決める。

### 4.1 `posts` の変更

| 変更                                                                                                    | 目的                                                             | Issue   |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------- |
| `create unique index posts_repost_once_idx on posts (author_id, repost_of) where repost_of is not null` | 二重リポストの防止。`reposted_by_me` の `exists` にも使う        | XCL-175 |
| `create index posts_repost_of_idx on posts (repost_of) where repost_of is not null`                     | 元の投稿の削除時の連鎖削除と、プロフィール以外からの逆引き       | XCL-175 |
| `alter table posts add column repost_count integer not null default 0` と `check (repost_count >= 0)`   | リポスト数                                                       | XCL-175 |
| `posts_insert_own` に `repost_count = 0` を足す                                                         | 作成時にカウンタを偽らせない (like_count と同じ)                 | XCL-175 |
| insert 前のトリガー `validate_post_reference`                                                           | `reply_to`・`quote_of`・`repost_of` の参照先がリポスト行なら拒否 | XCL-175 |
| `alter table posts add column is_quote boolean not null default false`                                  | 元が消えた引用を見分ける (ADR-0041)                              | XCL-177 |
| insert 前のトリガーで `new.is_quote := new.quote_of is not null`                                        | クライアントの値を使わない                                       | XCL-177 |
| `check (quote_of is null or is_quote)`                                                                  | 引用なのに `is_quote = false` の行を作らせない                   | XCL-177 |
| `create index posts_quote_of_idx on posts (quote_of) where quote_of is not null`                        | 元の投稿の削除時の `set null` を速くする                         | XCL-177 |

- 既存の行への影響: 今リポスト・引用を作る画面はないので、既存の行はないはず。migration では、重複するリポストがあれば古い方を残して消してから一意インデックスを作る。既存の引用 (`quote_of is not null`) は `is_quote = true` に埋める。
- `is_quote` のトリガーと `validate_post_reference` は 1 つの関数にまとめてよい (`before insert`)。RLS の `with check` は before トリガーの後の値で判定されるので、`is_quote` はクライアントが送っても上書きされる。
- `posts` には update の GRANT がないので、作成後に `is_quote` や `repost_count` を変えられない (カウンタは security definer のトリガーだけが変える)。

### 4.2 リポストのカウンタ

- `after insert or delete on posts` のトリガー `update_post_repost_count` (security definer、`search_path = ''`、`authenticated` などから execute を revoke)。`repost_of` があるときだけ、元の投稿の `repost_count` を ±1 (`greatest(…, 0)`)。
- 元の投稿の削除で連鎖削除されるリポスト行の delete でもトリガーが動くが、元の行はすでに消えるので update は 0 件で済む。
- 引用は `repost_count` に数えない (未決事項 9.4)。

### 4.3 リポスト数とリポスト済みの返し方

いいね (ADR-0028) と同じ形にする。ブックマーク (ADR-0034) の id 一覧方式にはしない。

- 理由: リポストは、いいねと同じく「数」と「自分が押したか」を同時に楽観的に更新する。数と状態が同じ行にあれば、取り直しで食い違わない。ブックマークは数を出さないので id 一覧で足りた。
- RPC: `repost_count` と、`exists (select 1 from posts r where r.repost_of = c.id and r.author_id = auth.uid())` の `reposted_by_me` を返す。部分一意インデックスで引ける。
- 埋め込み (詳細・リプライ・ブックマーク): `my_repost:posts!repost_of(id)` を埋め込み、`my_repost.author_id` を自分の id で絞る (`likes(user_id)` と同じ方法)。`posts` には自分自身への FK が 3 本あり、FK 名 (`posts_repost_of_fkey`) だと親・子の両方向に当たって曖昧になるので、列名で向きを決める (XCL-147)。`posts!repost_of` は「この投稿を `repost_of` に持つ行」(子の向き)。

### 4.4 RLS の方針

`posts` のポリシーは増やさない。

| 操作                 | 誰が                            | ポリシー                                        |
| -------------------- | ------------------------------- | ----------------------------------------------- |
| リポスト・引用を読む | ログイン済みの全員              | `posts_select_all` (今のまま)                   |
| リポスト・引用を作る | 本人 (`author_id = auth.uid()`) | `posts_insert_own` に `repost_count = 0` を足す |
| リポストを取り消す   | 本人                            | `posts_delete_own` (今のまま)                   |
| 他人のリポストを消す | できない                        | `posts_delete_own` で 0 件                      |
| 未ログイン           | 何もできない                    | `anon` に GRANT なし (今のまま)                 |

### 4.5 通知

`notifications` の `type` に `repost` と `quote` を足す (`notifications_type_check` を作り直す)。

| type     | 受け取り手     | `post_id`                   | 作る                                         | 消す                                                                        |
| -------- | -------------- | --------------------------- | -------------------------------------------- | --------------------------------------------------------------------------- |
| `repost` | 元の投稿の作者 | 元の投稿 (いいねと同じ)     | リポスト行の insert (自分の投稿なら作らない) | 取り消しの delete でトリガーが消す。元の投稿が消えたら `post_id` の cascade |
| `quote`  | 元の投稿の作者 | 引用の投稿 (リプライと同じ) | 引用の insert (自分の投稿なら作らない)       | 引用を消したら `post_id` の cascade。元の投稿が消えても通知は残る           |

- トリガーは `notify_on_repost` と `notify_on_quote` (または `notify_on_reply` を広げる)。security definer。
- Realtime (ADR-0032) は INSERT を合図に取り直すだけなので、変更は要らない。
- クライアント: `NotificationType` と `notificationMessage` に 2 つ足す。`quote` の通知の本文は引用の本文、`repost` は元の投稿の本文 (今の `posts(body)` の埋め込みのまま)。通知を押したときの行き先は、どちらも `post_id` の詳細。

## 5. API / RPC

認証は今と同じ。RPC はすべて `security invoker`、`authenticated` だけに execute を付け、`public`・`anon` から revoke する。戻り値の形が変わる RPC は、drop して作り直し、権限を付け直す (ADR-0026 の手順)。

### 5.1 共通の行の形 (エントリ)

`get_timeline`・`get_user_posts`・`search_posts` は同じ列を返す (ADR-0040)。

| 列                                                                                                                                     | 意味                                                                        |
| -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `entry_id`, `entry_created_at`                                                                                                         | 並びとカーソルに使う行 (リポストならリポスト行、そうでなければ投稿そのもの) |
| `reposted_by_id`, `reposted_by_handle`, `reposted_by_display_name`                                                                     | リポストした人。リポストでなければ null                                     |
| `id`, `author_id`, `body`, `reply_to`, `quote_of`, `is_quote`, `created_at`                                                            | 表示する投稿 (リポストなら元の投稿)                                         |
| `handle`, `display_name`, `avatar_url`                                                                                                 | 表示する投稿の作者                                                          |
| `reply_count`, `like_count`, `liked_by_me`, `repost_count`, `reposted_by_me`                                                           | 表示する投稿の数と状態                                                      |
| `quoted_author_id`, `quoted_handle`, `quoted_display_name`, `quoted_avatar_url`, `quoted_body`, `quoted_created_at`, `quoted_is_quote` | 引用先 (引用でない・消えたときは null)                                      |

- 既存の列名 (`id`, `created_at` など) は「表示する投稿」の意味のまま残す。クライアントのいいね・ブックマーク・削除のキャッシュ更新は `post.id` で行っているので、そのまま動く。
- 実装の形: `from posts e join posts c on c.id = coalesce(e.repost_of, e.id) left join profiles rp on e.repost_of is not null and rp.id = e.author_id left join posts q on q.id = c.quote_of left join profiles qp on qp.id = q.author_id`。並びとカーソルは `(e.created_at, e.id)`。
- 画像は今と同じく `attachMedia` で後から読む。対象の id に、引用先の id も含める。

### 5.2 RPC の一覧

| RPC              | 変更     | 引数                                                                           | リポスト                                                                       | Issue   |
| ---------------- | -------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ------- |
| `get_timeline`   | 作り直し | 今と同じ (`p_before_created_at`, `p_before_id`, `p_limit`, `p_following_only`) | `p_following_only = true` のときだけ含める。フォロー中の人の「投稿とリポスト」 | XCL-176 |
| `get_user_posts` | 新規     | `p_author_id uuid`, `p_before_created_at`, `p_before_id`, `p_limit`            | その人のリポストを含める (リプライは除く)                                      | XCL-176 |
| `search_posts`   | 作り直し | 今と同じ                                                                       | 含めない (`e.repost_of is null`)                                               | XCL-176 |
| `search_users`   | 変えない | —                                                                              | —                                                                              | —       |

- 「フォロー中」の条件: エントリの作者 (`e.author_id`) を自分がフォローしている。自分のリポスト・投稿は今と同じ扱い (今のフォロー中は自分の投稿を含まない。変えない)。
- XCL-177 で `is_quote` を足すときも、3 つをもう一度作り直す。`quoted_*` は XCL-176 で先に入れ、作り直しを 1 回で済ませる (`is_quote` の列だけ XCL-177)。順番は 11 章を参照。

### 5.3 テーブルを直接読む経路

| 関数 (`posts-api.ts`)  | 変更                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `fetchPost`            | `repost_count`、`my_repost` の埋め込み、引用先 `quoted:quote_of(...)` の埋め込みを足す。`repost_of` がある行なら、元の投稿を読み直して返す |
| `fetchRepliesPage`     | `fetchPost` と同じ列。リプライの参照先はリポスト行にならない (トリガーで拒否)                                                              |
| `fetchBookmarkedPosts` | 同じ列                                                                                                                                     |
| `fetchUserPostsPage`   | `get_user_posts` の RPC に置き換える                                                                                                       |
| `createPost`           | 引数に `quoteOf` を足す。`reply_to` と同時には渡さない                                                                                     |
| `repostPost` (新規)    | `insert { author_id, repost_of }`。重複 (23505) は成功扱い (いいねと同じ)                                                                  |
| `unrepostPost` (新規)  | `delete where author_id = me and repost_of = <id>`。0 件でも成功                                                                           |

- 自己参照の埋め込みは列名で書く (4.3)。引用先 (親の向き) は列名だけの `quoted:quote_of(...)`。`posts!quote_of(...)` と書くと子の向き (この投稿を引用した行の一覧) になるので使わない。

### 5.4 クライアントの型

```ts
type Post = {
  id: string; // 表示する投稿 (リポストなら元の投稿)
  entryId: string; // リスト・カーソルの行 (リポスト行か、投稿そのもの)
  entryCreatedAt: string;
  repostedBy: { id: string; handle: string; displayName: string } | null;
  repostCount: number;
  repostedByMe: boolean;
  // 引用でない: null / 元が消えた: { deleted: true } / ある: 埋め込みの中身
  quote: QuotedPost | { deleted: true } | null;
  // …今の列
};
```

- リストの key は `entryId`。`toPage` のカーソルは `entryCreatedAt` と `entryId` にする (今は `createdAt` と `id`。リポストを含むと、ここを変えないとページの境目で重複・欠落が出る)。
- `useToggleRepost`: いいねと同じく楽観的に `repostCount` と `repostedByMe` を、`id` が同じすべてのキャッシュで書き換える。`scope` で直列にする。完了後、タイムライン (フォロー中)・自分のプロフィールの投稿一覧を取り直す (自分のリポストのエントリが増減するため)。

## 6. 外部サービス

使わない。課金・Webhook・Edge Functions もない。

## 7. ネイティブモジュールと開発ビルド

- 新しいライブラリは入れない。メニューは React Native の `Modal`、引用の埋め込みは既存の `PostCard` の部品と `expo-image` で作る。
- Expo Go と Web で動く。開発ビルドは要らない (expo `~58.0.26`)。

## 8. 環境変数と秘密情報

新しい環境変数・秘密情報はない。今の `EXPO_PUBLIC_SUPABASE_URL` などのまま。

## 9. リスク・未決事項・選択肢

### 9.1 「おすすめ」タブにリポストを出すか (決定)

- A (決定): 出さない。「おすすめ」は全員の投稿を新しい順に出しているので、リポストは同じ内容の繰り返しになる。
- B: 出す。X に近いが、人気の投稿がリポストの数だけ並ぶ。
- 「おすすめ」がランキングになったら、もう一度決める。

### 9.2 プロフィールに自分以外の人のリポストをどう出すか

決定: X と同じく、投稿タブにその人の投稿とリポストを新しい順に混ぜる。タブを分ける案 (投稿 / リポスト) もあるが、画面とクエリが増える。

### 9.3 同じ投稿の重複

フォロー中のタイムラインで、元の投稿と、複数の人のリポストが別々に並ぶ。決定: 今は重複を消さない (ページをまたいだ重複の除去は、カーソルとの整合が難しい)。気になれば、後で「同じ投稿の 2 件目以降を隠す」をクライアントで行う。

### 9.4 引用の数を出すか

決定: 今は出さない (`repost_count` に含めない)。X のように「引用」の一覧と数を出すなら、`quote_count` のカウンタと、詳細の「引用」の一覧を別の Issue にする。

### 9.5 古いクライアントとの互換

- RPC の戻り値は列を足すだけで、既存の列名と意味は残す。ただし「フォロー中」にリポストが入ると、古いクライアントは表示する投稿の `created_at` をカーソルに使うので、ページの境目で重複・欠落が出る。
- Web は `main` のデプロイで RPC とクライアントがほぼ同時に変わる。ネイティブのバイナリが古いまま残るときは、`get_timeline` に `p_include_reposts boolean default false` を足し、新しいクライアントだけが true を渡す案がある。決定: ネイティブはまだ配布していないので、引数は足さない (配布していたら足す)。

### 9.6 元の投稿の削除で起きること

- リポスト: 連鎖削除。リポストの通知も `post_id` の cascade で消える。クライアントは、削除した投稿の `id` を持つエントリをすべてキャッシュから外す (今の `useDeletePost` は `id` で外すので、`id` = 表示する投稿にしておけばそのまま動く)。
- 引用: 残る。`quote_of` が null になり、「元の投稿は削除されました」と出る。引用の通知は残る。

### 9.7 リプライの参照先がリポスト行になる穴 (既存)

今も、API から直接 `reply_to` にリポスト行の id を入れられる。XCL-175 の `validate_post_reference` で一緒に塞ぐ。既存の行は確かめてから入れる (ないはず)。

### 9.8 リプライの元が消えたとき

`reply_to` も `on delete set null` で、元が消えると「普通の投稿」と区別がつかない。引用と同じ問題だが、今回は扱わない (技術負債の候補)。

## 10. テストの方針

### 10.1 DB (pgTAP、`supabase/tests/database/`)

新しいファイル `reposts.test.sql` (XCL-175・XCL-176)、`quotes.test.sql` (XCL-177)。既存の `get_timeline.test.sql`・`search.test.sql`・`notifications.test.sql`・`posts.test.sql` も直す。

リポスト (1〜10 は XCL-175、11〜16 は XCL-176):

1. 構造: `repost_count` の列・既定値 0・`check`。`posts_repost_once_idx` が一意の部分インデックスである。
2. GRANT: `authenticated` に `posts` の update がない (カウンタを直接変えられない)。`update_post_repost_count` を `authenticated` が実行できない。
3. RLS 本人: 自分のリポストを作れる。同じ投稿の 2 回目は 23505。取り消し (`delete`) できる。取り消した後にもう一度リポストできる。
4. RLS 他人: 他人を `author_id` にしたリポストは 42501。他人のリポストの `delete` は 0 件。
5. RLS 未ログイン: `anon` は `posts` を読めない・作れない (既存の確認を残す)。
6. 作成時に `repost_count = 1` を送ると拒否される。
7. トリガー: リポストで元の `repost_count` が +1、取り消しで -1。元を消すとリポスト行も消える。
8. トリガー: リポスト行へのリポスト・引用・リプライは拒否される (エラーコードを決めて確かめる。例: `P0001` か `23514`)。
9. 自分の投稿のリポストはできる。通知は作られない。
10. 通知: 他人のリポストで `repost` の通知ができる。取り消すと消える。元を消すと消える。
11. `get_timeline` (フォロー中): フォローしている人のリポストが、リポストした時刻で並ぶ。見出しの列が埋まる。`id` は元の投稿。フォローしていない人のリポストは出ない。
12. `get_timeline` (おすすめ): リポストは出ない。
13. カーソル: 同じ `entry_created_at` のエントリが `entry_id` で順に並び、ページをまたいで重複・欠落がない。リポストと元の投稿が混ざっていても同じ。
14. `reposted_by_me`・`repost_count`・`liked_by_me` が、リポストのエントリでも元の投稿の値になる。
15. `get_user_posts`: その人の投稿とリポストが新しい順。リプライは出ない。`anon` は実行できない。
16. `search_posts`: リポストは出ない。

引用 (XCL-177):

1. 構造: `is_quote` の列・既定値 false・`check (quote_of is null or is_quote)`。
2. 引用を作ると `is_quote = true` (クライアントが false を送っても)。普通の投稿で true を送っても false になる。
3. 元を消すと、引用は残り、`quote_of = null`、`is_quote = true`。
4. RLS: 他人を `author_id` にした引用は作れない。本文が空の引用は作れない (既存の `posts_body_required`)。
5. 通知: 他人の投稿の引用で `quote` の通知。自分の投稿の引用では作られない。引用を消すと通知も消える。元を消しても通知は残る。
6. RPC: `quoted_*` が埋まる。元が消えた引用は `quoted_*` が null で `is_quote = true`。3 つの RPC で同じ。

### 10.2 単体 (jest-expo + React Native Testing Library)

`posts-api.test.ts` の変換とカーソルは XCL-176、それ以外はリポストが XCL-147、引用が XCL-148。

- `posts-api.test.ts`: RPC の行から `Post` への変換 (リポストのエントリ・引用・元が消えた引用)。`toPage` のカーソルが `entryCreatedAt`/`entryId` になる。`repostPost` が 23505 を成功扱いにする。`createPost` が `quote_of` を送る。
- `post-card.test.tsx`: 見出し「○○ さんがリポスト」「あなたがリポスト」。リポストのボタンのラベルと状態。メニューの項目 (未リポスト・リポスト済み)。引用の埋め込みと「元の投稿は削除されました」。削除ボタンが元の投稿の作者のときだけ出る。
- `use-posts.test.ts`: `useToggleRepost` の楽観的更新と失敗時の巻き戻し。同じ `id` の複数のエントリが一緒に変わる。
- `src/__tests__/compose-screen.test.tsx`: `quote` の引数で元の投稿を埋め込み、送信で `quoteOf` を渡す。元が消えていると送信できない。
- `notification-text.test.ts`: `repost`・`quote` の文。

### 10.3 E2E (Playwright、`e2e/`)

- `posts.spec.ts` (または `reposts.spec.ts`): 2 人目のユーザーでフォロー → リポスト → 1 人目のフォロー中に見出しつきで出る → 取り消すと消える。
- 引用: メニューから引用 → 投稿画面に埋め込み → 送信 → タイムラインに埋め込みつきで出る → 元の投稿を消す → 「元の投稿は削除されました」。

### 10.4 シミュレータ・実機での確認 (人)

- リポストのメニュー (`Modal`) が iOS・Android・Web で同じように開閉し、戻るボタン (Android) で閉じる。
- 投稿画面 (モーダル) の上で、引用の埋め込みとキーボードが重ならない。
- 長い見出し (表示名が長い人のリポスト) が 1 行で省略される。

## 11. 必要な migration と RPC の変更の一覧

| #   | migration (仮の名前)            | 中身                                                                                                                                                                                                      | Issue   |
| --- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1   | `add_reposts.sql`               | 重複リポストの掃除、`posts_repost_once_idx`、`posts_repost_of_idx`、`repost_count` と `check`、`posts_insert_own` の作り直し、`validate_post_reference` のトリガー、`update_post_repost_count` のトリガー | XCL-175 |
| 2   | `add_repost_notifications.sql`  | `notifications_type_check` に `repost`、`notify_on_repost` のトリガー (insert / delete)                                                                                                                   | XCL-175 |
| 3   | `add_reposts_to_post_rpcs.sql`  | `get_timeline`・`search_posts` の作り直し (5.1 の形)、`get_user_posts` の新規、権限                                                                                                                       | XCL-176 |
| 4   | `add_quotes.sql`                | `is_quote` と `check`、既存の引用の埋め戻し、`validate_post_reference` で `is_quote` を立てる、`posts_quote_of_idx`                                                                                       | XCL-177 |
| 5   | `add_quote_notifications.sql`   | `notifications_type_check` に `quote`、`notify_on_quote` のトリガー                                                                                                                                       | XCL-177 |
| 6   | `add_is_quote_to_post_rpcs.sql` | 3 つの RPC に `is_quote` を足して作り直す                                                                                                                                                                 | XCL-177 |

#1・#2 (XCL-175) と #4〜#6 (XCL-177) は、それぞれ 1 つの migration にまとめてもよい (Issue の PR ごとに 1 つ)。

Issue の順番: XCL-175 → XCL-176 → XCL-177。XCL-176 は 5.4 のアプリの型 (`entryId`・`entryCreatedAt`・`repostedBy`・`quote`) とカーソル (`toPage`) の変更も含む。画面は XCL-147 (リポストのボタン・メニュー・見出し、`useToggleRepost`、3.1・3.2) が XCL-175・XCL-176 の後、XCL-148 (引用の投稿画面と埋め込み、3.3・3.4) が XCL-177 の後。
