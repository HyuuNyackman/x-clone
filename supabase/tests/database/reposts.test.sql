-- リポストの二重防止・リポスト数・参照先の検査・通知を確かめる (XCL-175)。
-- 対象のマイグレーション: 20261129110000_add_reposts.sql
-- 設計メモ: docs/design/repost-and-quote.md の 10.1 (リポストの 1〜10。11〜16 の RPC は post_entries.test.sql)
-- 実行: supabase test db (トランザクションの中で動き、最後に rollback する)

begin;

select plan(47);

-- ===== 構造 =====

select has_column('public', 'posts', 'repost_count', 'posts にリポスト数の列がある');
select col_type_is('public', 'posts', 'repost_count', 'integer', 'repost_count は integer');
select col_not_null('public', 'posts', 'repost_count', 'repost_count は not null');
select col_default_is('public', 'posts', 'repost_count', '0', 'repost_count の既定値は 0');
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.posts'::regclass
      and conname = 'posts_repost_count_nonnegative'
      and contype = 'c'
  ),
  'repost_count >= 0 の check がある'
);
select has_index('public', 'posts', 'posts_repost_once_idx', array['author_id', 'repost_of'], '(author_id, repost_of) のインデックスがある');
select ok(
  (
    select i.indisunique and i.indpred is not null
    from pg_index i
    where i.indexrelid = 'public.posts_repost_once_idx'::regclass
  ),
  'posts_repost_once_idx は一意の部分インデックス'
);
select is(
  pg_get_expr(i.indpred, i.indrelid),
  '(repost_of IS NOT NULL)',
  'posts_repost_once_idx は repost_of があるときだけ'
)
from pg_index i
where i.indexrelid = 'public.posts_repost_once_idx'::regclass;
select has_index('public', 'posts', 'posts_repost_of_idx', array['repost_of'], '(repost_of) のインデックスがある');
select has_trigger('public', 'posts', 'on_repost_changed', 'リポスト数のトリガーがある');
select has_trigger('public', 'posts', 'on_post_validate_reference', '参照先の検査のトリガーがある');
select has_trigger('public', 'posts', 'on_repost_notify', 'リポストの通知のトリガーがある');

-- ===== 権限 (GRANT) =====

select ok(
  not has_table_privilege('authenticated', 'public.posts', 'UPDATE'),
  'authenticated に posts の update がない (カウンタを直接変えられない)'
);
select is(
  has_function_privilege('authenticated', 'public.update_post_repost_count()', 'execute')
    or has_function_privilege('authenticated', 'public.validate_post_reference()', 'execute')
    or has_function_privilege('authenticated', 'public.notify_on_repost()', 'execute'),
  false,
  'リポスト用のトリガー関数は authenticated から直接呼べない'
);

-- ===== 準備: ユーザー 2 人と投稿 =====

insert into auth.users (id, email) values
  ('a7100000-0000-0000-0000-000000000001', 'rp1@example.com'),
  ('a7200000-0000-0000-0000-000000000002', 'rp2@example.com');

-- u2 の投稿 (u1 がリポストする)、u1 の投稿 (自分でリポストする)、u2 のリポスト行 (参照先の検査用)。
insert into public.posts (id, author_id, body) values
  ('b7200000-0000-0000-0000-000000000001', 'a7200000-0000-0000-0000-000000000002', 'u2 の投稿'),
  ('b7100000-0000-0000-0000-000000000001', 'a7100000-0000-0000-0000-000000000001', 'u1 の投稿');
insert into public.posts (id, author_id, repost_of) values
  ('b7200000-0000-0000-0000-0000000000f1', 'a7200000-0000-0000-0000-000000000002', 'b7100000-0000-0000-0000-000000000001');

select is(
  (select repost_count from public.posts where id = 'b7200000-0000-0000-0000-000000000001'),
  0,
  '新しい投稿のリポスト数は 0'
);

-- ===== 本人 (u1) =====

set local role authenticated;
do $$
begin
  perform set_config(
    'request.jwt.claims',
    '{"sub": "a7100000-0000-0000-0000-000000000001", "role": "authenticated"}',
    true
  );
end $$;

select lives_ok(
  $$insert into public.posts (id, author_id, repost_of) values ('b7100000-0000-0000-0000-0000000000f1', 'a7100000-0000-0000-0000-000000000001', 'b7200000-0000-0000-0000-000000000001')$$,
  '他人の投稿をリポストできる'
);
select is(
  (select repost_count from public.posts where id = 'b7200000-0000-0000-0000-000000000001'),
  1,
  'リポストで元のリポスト数が +1'
);
select throws_ok(
  $$insert into public.posts (author_id, repost_of) values ('a7100000-0000-0000-0000-000000000001', 'b7200000-0000-0000-0000-000000000001')$$,
  '23505', null,
  '同じ投稿の 2 回目のリポストは 23505'
);
select is(
  (select repost_count from public.posts where id = 'b7200000-0000-0000-0000-000000000001'),
  1,
  '2 回目が拒否されても、リポスト数は 1 のまま'
);

-- 通知は u2 にだけ見えるので、確かめるときは管理者に戻す。
reset role;
select is(
  (
    select count(*)::int from public.notifications
    where user_id = 'a7200000-0000-0000-0000-000000000002'
      and type = 'repost'
      and actor_id = 'a7100000-0000-0000-0000-000000000001'
      and post_id = 'b7200000-0000-0000-0000-000000000001'
  ),
  1,
  '他人の投稿をリポストすると、元の作者に repost の通知ができる (post_id は元の投稿)'
);
set local role authenticated;

-- 作成時にカウンタを偽れない
select throws_ok(
  $$insert into public.posts (author_id, body, repost_count) values ('a7100000-0000-0000-0000-000000000001', 'カウンタを偽る', 1)$$,
  '42501', null,
  '作成時に repost_count = 1 を送ると拒否される'
);
select throws_ok(
  $$update public.posts set repost_count = 100 where id = 'b7200000-0000-0000-0000-000000000001'$$,
  '42501', null,
  'repost_count を直接更新できない'
);

-- 他人
select throws_ok(
  $$insert into public.posts (author_id, repost_of) values ('a7200000-0000-0000-0000-000000000002', 'b7200000-0000-0000-0000-000000000001')$$,
  '42501', null,
  '他人を author_id にしたリポストは 42501'
);
select lives_ok(
  $$delete from public.posts where id = 'b7200000-0000-0000-0000-0000000000f1'$$,
  '他人のリポストの delete はエラーにならない'
);
select is(
  (select count(*)::int from public.posts where id = 'b7200000-0000-0000-0000-0000000000f1'),
  1,
  '他人のリポストの delete は 0 件 (行が残る)'
);

-- 参照先の検査 (リポスト行は参照先にできない。エラーコードは 23514)
select throws_ok(
  $$insert into public.posts (author_id, repost_of) values ('a7100000-0000-0000-0000-000000000001', 'b7200000-0000-0000-0000-0000000000f1')$$,
  '23514', null,
  'リポスト行はリポストできない'
);
select throws_ok(
  $$insert into public.posts (author_id, body, quote_of) values ('a7100000-0000-0000-0000-000000000001', '引用', 'b7200000-0000-0000-0000-0000000000f1')$$,
  '23514', null,
  'リポスト行は引用できない'
);
select throws_ok(
  $$insert into public.posts (author_id, body, reply_to) values ('a7100000-0000-0000-0000-000000000001', 'リプライ', 'b7200000-0000-0000-0000-0000000000f1')$$,
  '23514', null,
  'リポスト行にはリプライできない'
);
select lives_ok(
  $$insert into public.posts (author_id, body, quote_of) values ('a7100000-0000-0000-0000-000000000001', '引用', 'b7200000-0000-0000-0000-000000000001')$$,
  'ふつうの投稿は引用できる'
);
select lives_ok(
  $$insert into public.posts (author_id, body, reply_to) values ('a7100000-0000-0000-0000-000000000001', 'リプライ', 'b7200000-0000-0000-0000-000000000001')$$,
  'ふつうの投稿にはリプライできる'
);
select is(
  (select repost_count from public.posts where id = 'b7200000-0000-0000-0000-000000000001'),
  1,
  '引用とリプライはリポスト数に数えない'
);

-- 自分の投稿のリポスト
select lives_ok(
  $$insert into public.posts (id, author_id, repost_of) values ('b7100000-0000-0000-0000-0000000000f2', 'a7100000-0000-0000-0000-000000000001', 'b7100000-0000-0000-0000-000000000001')$$,
  '自分の投稿をリポストできる'
);
select is(
  (select repost_count from public.posts where id = 'b7100000-0000-0000-0000-000000000001'),
  2,
  '自分の投稿のリポストも数える (u2 と u1 の 2 件)'
);

-- 取り消し
select lives_ok(
  $$delete from public.posts where id = 'b7100000-0000-0000-0000-0000000000f1'$$,
  '自分のリポストを取り消せる'
);
select is(
  (select count(*)::int from public.posts where id = 'b7100000-0000-0000-0000-0000000000f1'),
  0,
  '取り消したリポスト行は消えている'
);
select is(
  (select repost_count from public.posts where id = 'b7200000-0000-0000-0000-000000000001'),
  0,
  '取り消しで元のリポスト数が -1'
);

reset role;
select is(
  (
    select count(*)::int from public.notifications
    where type = 'repost' and actor_id = 'a7100000-0000-0000-0000-000000000001'
  ),
  0,
  '取り消すと repost の通知が消える。自分の投稿のリポストでは通知を作らない'
);
set local role authenticated;

select lives_ok(
  $$insert into public.posts (id, author_id, repost_of) values ('b7100000-0000-0000-0000-0000000000f3', 'a7100000-0000-0000-0000-000000000001', 'b7200000-0000-0000-0000-000000000001')$$,
  '取り消した後にもう一度リポストできる'
);
select is(
  (select repost_count from public.posts where id = 'b7200000-0000-0000-0000-000000000001'),
  1,
  'もう一度のリポストで、リポスト数は 1'
);

reset role;

select is(
  (select count(*)::int from public.notifications where type = 'repost' and post_id = 'b7200000-0000-0000-0000-000000000001'),
  1,
  'もう一度のリポストで、通知もまた 1 件できる'
);

-- ===== 未ログイン (anon) =====

set local role anon;
do $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
end $$;

select throws_ok(
  $$select count(*) from public.posts$$,
  '42501', null,
  '未ログインでは posts を読めない'
);
select throws_ok(
  $$insert into public.posts (author_id, repost_of) values ('a7100000-0000-0000-0000-000000000001', 'b7200000-0000-0000-0000-000000000001')$$,
  '42501', null,
  '未ログインではリポストできない'
);

reset role;

-- ===== 元の投稿を消す =====

select lives_ok(
  $$delete from public.posts where id = 'b7200000-0000-0000-0000-000000000001'$$,
  '元の投稿を消せる (管理者権限)'
);
select is(
  (select count(*)::int from public.posts where repost_of = 'b7200000-0000-0000-0000-000000000001' or id = 'b7100000-0000-0000-0000-0000000000f3'),
  0,
  '元を消すとリポスト行も消える'
);
select is(
  (select count(*)::int from public.notifications where type = 'repost' and actor_id = 'a7100000-0000-0000-0000-000000000001'),
  0,
  '元を消すと repost の通知も消える'
);

-- 通知の type の制約
select throws_ok(
  $$insert into public.notifications (user_id, type, actor_id) values ('a7100000-0000-0000-0000-000000000001', 'repost', 'a7200000-0000-0000-0000-000000000002')$$,
  '23514', null,
  'repost の通知は post_id が必須'
);
select lives_ok(
  $$insert into public.notifications (user_id, type, actor_id, post_id) values ('a7100000-0000-0000-0000-000000000001', 'repost', 'a7200000-0000-0000-0000-000000000002', 'b7100000-0000-0000-0000-000000000001')$$,
  'notifications_type_check は repost を受け付ける'
);

select * from finish();

rollback;
