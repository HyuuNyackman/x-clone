-- 引用の DB を確かめる (XCL-177): is_quote、元が消えた引用、引用の通知、RPC の is_quote。
-- 対象のマイグレーション: 20261129130000_add_quotes.sql
-- 設計メモ: docs/design/repost-and-quote.md の 10.1 (引用の 1〜6)、ADR-0041
-- 実行: supabase test db (トランザクションの中で動き、最後に rollback する)

begin;

select plan(50);

-- ===== 1. 構造 =====

select has_column('public', 'posts', 'is_quote', 'posts に is_quote の列がある');
select col_type_is('public', 'posts', 'is_quote', 'boolean', 'is_quote は boolean');
select col_not_null('public', 'posts', 'is_quote', 'is_quote は not null');
select col_default_is('public', 'posts', 'is_quote', 'false', 'is_quote の既定値は false');
select is(
  (
    select pg_get_constraintdef(oid)
    from pg_constraint
    where conrelid = 'public.posts'::regclass and conname = 'posts_quote_flag_check' and contype = 'c'
  ),
  'CHECK (((quote_of IS NULL) OR is_quote))',
  'check (quote_of is null or is_quote) がある'
);
select has_index('public', 'posts', 'posts_quote_of_idx', array['quote_of'], 'posts_quote_of_idx がある');
select is(
  (select pg_get_expr(i.indpred, i.indrelid) from pg_index i where i.indexrelid = 'public.posts_quote_of_idx'::regclass),
  '(quote_of IS NOT NULL)',
  'posts_quote_of_idx は quote_of があるときだけの部分インデックス'
);
select has_trigger('public', 'posts', 'on_quote_notify', '引用の通知のトリガーがある');
select is(
  has_function_privilege('authenticated', 'public.notify_on_quote()', 'execute'),
  false,
  'notify_on_quote は authenticated から直接呼べない'
);
select ok(
  (select pg_get_constraintdef(oid) from pg_constraint
   where conrelid = 'public.notifications'::regclass and conname = 'notifications_type_check') like '%''quote''%',
  'notifications_type_check は quote を受け付ける'
);

-- ===== 準備: ユーザー 2 人と投稿 =====

insert into auth.users (id, email) values
  ('a9100000-0000-0000-0000-000000000001', 'qt1@example.com'),
  ('a9200000-0000-0000-0000-000000000002', 'qt2@example.com');

insert into public.posts (id, author_id, body) values
  ('b9200000-0000-0000-0000-000000000001', 'a9200000-0000-0000-0000-000000000002', 'u2 の元の投稿 qtxsrc'),
  ('b9100000-0000-0000-0000-000000000001', 'a9100000-0000-0000-0000-000000000001', 'u1 の元の投稿 qtxown');

-- 管理者 (postgres) で、既定値と既存の引用の埋め戻しに近い状態も確かめる。
select is(
  (select is_quote from public.posts where id = 'b9200000-0000-0000-0000-000000000001'),
  false,
  '普通の投稿の is_quote は false'
);

-- ===== 2. 本人 (u1): 引用を作る =====

set local role authenticated;
do $$
begin
  perform set_config(
    'request.jwt.claims',
    '{"sub": "a9100000-0000-0000-0000-000000000001", "role": "authenticated"}',
    true
  );
end $$;

select lives_ok(
  $$insert into public.posts (id, author_id, body, quote_of, is_quote) values ('b9100000-0000-0000-0000-0000000000a1', 'a9100000-0000-0000-0000-000000000001', '引用 A qtxq', 'b9200000-0000-0000-0000-000000000001', false)$$,
  'クライアントが is_quote = false を送っても、引用を作れる'
);
select is(
  (select is_quote from public.posts where id = 'b9100000-0000-0000-0000-0000000000a1'),
  true,
  '引用の is_quote は true (クライアントの値は使われない)'
);
select lives_ok(
  $$insert into public.posts (id, author_id, body, is_quote) values ('b9100000-0000-0000-0000-0000000000a2', 'a9100000-0000-0000-0000-000000000001', '普通の投稿 qtxplain', true)$$,
  '普通の投稿で is_quote = true を送っても作れる (値は上書きされる)'
);
select is(
  (select is_quote from public.posts where id = 'b9100000-0000-0000-0000-0000000000a2'),
  false,
  '普通の投稿の is_quote は false のまま'
);
select lives_ok(
  $$insert into public.posts (id, author_id, body, quote_of) values ('b9100000-0000-0000-0000-0000000000a3', 'a9100000-0000-0000-0000-000000000001', '自分の投稿の引用 qtxself', 'b9100000-0000-0000-0000-000000000001')$$,
  '自分の投稿を引用できる'
);
select throws_ok(
  $$update public.posts set is_quote = false where id = 'b9100000-0000-0000-0000-0000000000a1'$$,
  '42501', null,
  'is_quote を後から更新できない (update の GRANT がない)'
);

-- RLS: 他人の名前・空の本文
select throws_ok(
  $$insert into public.posts (author_id, body, quote_of) values ('a9200000-0000-0000-0000-000000000002', 'なりすまし', 'b9200000-0000-0000-0000-000000000001')$$,
  '42501', null,
  '他人を author_id にした引用は作れない'
);
select throws_ok(
  $$insert into public.posts (author_id, body, quote_of) values ('a9100000-0000-0000-0000-000000000001', '', 'b9200000-0000-0000-0000-000000000001')$$,
  '23514', null,
  '本文が空の引用は作れない'
);

-- ===== 3. 通知 =====

reset role;
select is(
  (
    select count(*)::int from public.notifications
    where user_id = 'a9200000-0000-0000-0000-000000000002'
      and type = 'quote'
      and actor_id = 'a9100000-0000-0000-0000-000000000001'
      and post_id = 'b9100000-0000-0000-0000-0000000000a1'
  ),
  1,
  '他人の投稿の引用で、元の作者に quote の通知ができる (post_id は引用の投稿)'
);
select is(
  (select count(*)::int from public.notifications where type = 'quote' and post_id = 'b9100000-0000-0000-0000-0000000000a3'),
  0,
  '自分の投稿の引用では通知が作られない'
);

-- ===== 4. RPC (元がある引用) =====
-- u2 として読む。get_user_posts は u1 の投稿を、search_posts は本文で、get_timeline は広い limit で引く。

set local role authenticated;
do $$
begin
  perform set_config(
    'request.jwt.claims',
    '{"sub": "a9200000-0000-0000-0000-000000000002", "role": "authenticated"}',
    true
  );
end $$;

select is(
  (select is_quote from public.get_user_posts('a9100000-0000-0000-0000-000000000001') where id = 'b9100000-0000-0000-0000-0000000000a1'),
  true,
  'get_user_posts: 引用の is_quote は true'
);
select is(
  (select is_quote from public.get_user_posts('a9100000-0000-0000-0000-000000000001') where id = 'b9100000-0000-0000-0000-0000000000a2'),
  false,
  'get_user_posts: 普通の投稿の is_quote は false'
);
select is(
  (select quoted_body from public.get_user_posts('a9100000-0000-0000-0000-000000000001') where id = 'b9100000-0000-0000-0000-0000000000a1'),
  'u2 の元の投稿 qtxsrc',
  'get_user_posts: quoted_body が埋まる'
);
select is(
  (select quoted_author_id from public.get_user_posts('a9100000-0000-0000-0000-000000000001') where id = 'b9100000-0000-0000-0000-0000000000a1'),
  'a9200000-0000-0000-0000-000000000002'::uuid,
  'get_user_posts: quoted_author_id が埋まる'
);
select is(
  (select quoted_is_quote from public.get_user_posts('a9100000-0000-0000-0000-000000000001') where id = 'b9100000-0000-0000-0000-0000000000a1'),
  false,
  'get_user_posts: 引用先が普通の投稿なら quoted_is_quote は false'
);
select is(
  (select is_quote from public.search_posts('qtxq') where id = 'b9100000-0000-0000-0000-0000000000a1'),
  true,
  'search_posts: 引用の is_quote は true'
);
select is(
  (select quoted_body from public.search_posts('qtxq') where id = 'b9100000-0000-0000-0000-0000000000a1'),
  'u2 の元の投稿 qtxsrc',
  'search_posts: quoted_body が埋まる'
);
select is(
  (select is_quote from public.get_timeline(null, null, 100, false) where id = 'b9100000-0000-0000-0000-0000000000a1'),
  true,
  'get_timeline: 引用の is_quote は true'
);
select is(
  (select quoted_body from public.get_timeline(null, null, 100, false) where id = 'b9100000-0000-0000-0000-0000000000a1'),
  'u2 の元の投稿 qtxsrc',
  'get_timeline: quoted_body が埋まる'
);
select is(
  (select is_quote from public.get_timeline(null, null, 100, false) where id = 'b9100000-0000-0000-0000-0000000000a2'),
  false,
  'get_timeline: 普通の投稿の is_quote は false'
);

-- ===== 5. 元の投稿を消す (u2 が自分の投稿を消す) =====

select lives_ok(
  $$delete from public.posts where id = 'b9200000-0000-0000-0000-000000000001'$$,
  '元の投稿を消せる'
);

reset role;
select is(
  (select count(*)::int from public.posts where id = 'b9100000-0000-0000-0000-0000000000a1'),
  1,
  '元を消しても、引用は残る'
);
select is(
  (select quote_of from public.posts where id = 'b9100000-0000-0000-0000-0000000000a1'),
  null,
  '元を消すと、引用の quote_of は null'
);
select is(
  (select is_quote from public.posts where id = 'b9100000-0000-0000-0000-0000000000a1'),
  true,
  '元を消しても、引用の is_quote は true のまま'
);
select is(
  (
    select count(*)::int from public.notifications
    where type = 'quote' and post_id = 'b9100000-0000-0000-0000-0000000000a1'
  ),
  1,
  '元を消しても、引用の通知は残る'
);

-- ===== 6. RPC (元が消えた引用) =====

set local role authenticated;
do $$
begin
  perform set_config(
    'request.jwt.claims',
    '{"sub": "a9200000-0000-0000-0000-000000000002", "role": "authenticated"}',
    true
  );
end $$;

select is(
  (select is_quote from public.get_user_posts('a9100000-0000-0000-0000-000000000001') where id = 'b9100000-0000-0000-0000-0000000000a1'),
  true,
  'get_user_posts: 元が消えた引用は is_quote = true'
);
select is(
  (select quote_of is null and quoted_author_id is null and quoted_handle is null and quoted_display_name is null
     and quoted_avatar_url is null and quoted_body is null and quoted_created_at is null and quoted_is_quote is null
   from public.get_user_posts('a9100000-0000-0000-0000-000000000001') where id = 'b9100000-0000-0000-0000-0000000000a1'),
  true,
  'get_user_posts: 元が消えた引用は quote_of と quoted_* が null'
);
select is(
  (select is_quote from public.search_posts('qtxq') where id = 'b9100000-0000-0000-0000-0000000000a1'),
  true,
  'search_posts: 元が消えた引用は is_quote = true'
);
select is(
  (select quote_of is null and quoted_author_id is null and quoted_handle is null and quoted_display_name is null
     and quoted_avatar_url is null and quoted_body is null and quoted_created_at is null and quoted_is_quote is null
   from public.search_posts('qtxq') where id = 'b9100000-0000-0000-0000-0000000000a1'),
  true,
  'search_posts: 元が消えた引用は quote_of と quoted_* が null'
);
select is(
  (select is_quote from public.get_timeline(null, null, 100, false) where id = 'b9100000-0000-0000-0000-0000000000a1'),
  true,
  'get_timeline: 元が消えた引用は is_quote = true'
);
select is(
  (select quote_of is null and quoted_author_id is null and quoted_handle is null and quoted_display_name is null
     and quoted_avatar_url is null and quoted_body is null and quoted_created_at is null and quoted_is_quote is null
   from public.get_timeline(null, null, 100, false) where id = 'b9100000-0000-0000-0000-0000000000a1'),
  true,
  'get_timeline: 元が消えた引用は quote_of と quoted_* が null'
);

-- ===== 7. 引用を消すと通知も消える (u1 が引用 A を消す) =====

do $$
begin
  perform set_config(
    'request.jwt.claims',
    '{"sub": "a9100000-0000-0000-0000-000000000001", "role": "authenticated"}',
    true
  );
end $$;
select lives_ok(
  $$delete from public.posts where id = 'b9100000-0000-0000-0000-0000000000a1'$$,
  '自分の引用を消せる'
);

reset role;
select is(
  (select count(*)::int from public.notifications where type = 'quote' and post_id = 'b9100000-0000-0000-0000-0000000000a1'),
  0,
  '引用を消すと、通知も消える'
);

-- 通知の「引用を消すと消える」を、元が残っている場合でも確かめる。
insert into public.posts (id, author_id, body) values
  ('b9200000-0000-0000-0000-000000000002', 'a9200000-0000-0000-0000-000000000002', 'u2 の 2 つ目の投稿');
insert into public.posts (id, author_id, body, quote_of) values
  ('b9100000-0000-0000-0000-0000000000b1', 'a9100000-0000-0000-0000-000000000001', '引用 B', 'b9200000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from public.notifications where type = 'quote' and post_id = 'b9100000-0000-0000-0000-0000000000b1'),
  1,
  '元が残っている引用の通知ができる'
);
delete from public.posts where id = 'b9100000-0000-0000-0000-0000000000b1';
select is(
  (select count(*)::int from public.notifications where type = 'quote' and post_id = 'b9100000-0000-0000-0000-0000000000b1'),
  0,
  '元が残っていても、引用を消すと通知が消える'
);

-- ===== 8. 未ログイン =====

set local role anon;
do $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
end $$;
select throws_ok(
  $$insert into public.posts (author_id, body, quote_of) values ('a9100000-0000-0000-0000-000000000001', '未ログインの引用', 'b9200000-0000-0000-0000-000000000002')$$,
  '42501', null,
  '未ログインでは引用を作れない'
);
select throws_ok(
  $$select * from public.get_timeline(null, null, 10, false)$$,
  '42501', null,
  '未ログインでは get_timeline を実行できない'
);
select throws_ok(
  $$select * from public.search_posts('qtx')$$,
  '42501', null,
  '未ログインでは search_posts を実行できない'
);
select throws_ok(
  $$select * from public.get_user_posts('a9100000-0000-0000-0000-000000000001')$$,
  '42501', null,
  '未ログインでは get_user_posts を実行できない'
);

reset role;
select * from finish();
rollback;
