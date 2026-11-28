-- 投稿の一覧の RPC が「エントリ」の形で返り、リポストを含めることを確かめる (XCL-176)。
-- 対象のマイグレーション: 20261129120000_add_reposts_to_post_rpcs.sql
-- 設計メモ: docs/design/repost-and-quote.md の 5.1・5.2、10.1 (リポストの 11〜16)
-- 実行: supabase test db (トランザクションの中で動き、最後に rollback する)

begin;

select plan(39);

-- ===== 構造・権限 =====

select has_function('public', 'get_user_posts', array['uuid', 'timestamp with time zone', 'uuid', 'integer'], 'get_user_posts がある');

select ok(
  has_function_privilege('authenticated', 'public.get_user_posts(uuid, timestamptz, uuid, int)', 'EXECUTE'),
  'authenticated は get_user_posts を実行できる'
);
select ok(
  not has_function_privilege('anon', 'public.get_user_posts(uuid, timestamptz, uuid, int)', 'EXECUTE'),
  'anon は get_user_posts を実行できない'
);
select ok(
  not has_function_privilege('public', 'public.get_user_posts(uuid, timestamptz, uuid, int)', 'EXECUTE'),
  'public は get_user_posts を実行できない'
);
select is(
  (
    select array_agg(p.proname::text order by p.proname)
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('get_timeline', 'get_user_posts', 'search_posts')
      and not p.prosecdef
  ),
  array['get_timeline', 'get_user_posts', 'search_posts'],
  '3 つの RPC は security invoker'
);

-- 3 つの RPC が同じ列を同じ順で返す (設計メモ 5.1)。
select is(
  (
    select array_agg(distinct pg_get_function_result(p.oid))
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('get_timeline', 'get_user_posts', 'search_posts')
  ),
  array[
    'TABLE(entry_id uuid, entry_created_at timestamp with time zone, reposted_by_id uuid, '
    'reposted_by_handle text, reposted_by_display_name text, id uuid, author_id uuid, body text, '
    'reply_to uuid, quote_of uuid, is_quote boolean, created_at timestamp with time zone, handle text, display_name text, '
    'avatar_url text, reply_count integer, like_count integer, liked_by_me boolean, repost_count integer, '
    'reposted_by_me boolean, quoted_author_id uuid, quoted_handle text, quoted_display_name text, '
    'quoted_avatar_url text, quoted_body text, quoted_created_at timestamp with time zone, quoted_is_quote boolean)'
  ],
  '3 つの RPC はエントリの列を返す'
);

-- ===== 準備 =====
-- u1 (見る人)、u2 (u1 がフォローする)、u3 (フォローしない)。
-- 同じ時刻 (00:00:05) に、u2 の投稿 p4 と u2 のリポスト (p1 の) を置き、entry_id で順番が決まることを確かめる。

insert into auth.users (id, email) values
  ('c1000000-0000-0000-0000-000000000001', 'en1@example.com'),
  ('c2000000-0000-0000-0000-000000000002', 'en2@example.com'),
  ('c3000000-0000-0000-0000-000000000003', 'en3@example.com');

update public.profiles set handle = 'entry_u2', display_name = 'ユーザー2'
  where id = 'c2000000-0000-0000-0000-000000000002';
update public.profiles set handle = 'entry_u3', display_name = 'ユーザー3', avatar_url = 'c3000000-0000-0000-0000-000000000003/a.jpg'
  where id = 'c3000000-0000-0000-0000-000000000003';

insert into public.posts (id, author_id, body, created_at) values
  ('f0000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000003', 'p1 (u3)', '2026-01-01 00:00:01+00'),
  ('f0000000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-000000000002', 'p2 (u2)', '2026-01-01 00:00:02+00'),
  ('f0000000-0000-0000-0000-000000000003', 'c1000000-0000-0000-0000-000000000001', 'p3 (u1)', '2026-01-01 00:00:03+00'),
  ('f0000000-0000-0000-0000-000000000004', 'c2000000-0000-0000-0000-000000000002', 'p4 (u2)', '2026-01-01 00:00:05+00');
-- u2 のリプライ (プロフィールの投稿一覧には出ない)。
insert into public.posts (id, author_id, body, reply_to, created_at) values
  ('f0000000-0000-0000-0000-0000000000a1', 'c2000000-0000-0000-0000-000000000002', 'reply (u2)', 'f0000000-0000-0000-0000-000000000001', '2026-01-01 00:00:06+00');
-- u2 の引用 (p1 を引用)。
insert into public.posts (id, author_id, body, quote_of, created_at) values
  ('f0000000-0000-0000-0000-0000000000b1', 'c2000000-0000-0000-0000-000000000002', 'quote (u2)', 'f0000000-0000-0000-0000-000000000001', '2026-01-01 00:00:07+00');
-- リポスト: u2 が p1 を (p4 と同じ時刻、id は p4 より大きい)、u3 が p2 を、u1 が p1 を。
insert into public.posts (id, author_id, repost_of, created_at) values
  ('f0000000-0000-0000-0000-0000000000f1', 'c2000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000001', '2026-01-01 00:00:05+00'),
  ('f0000000-0000-0000-0000-0000000000f2', 'c3000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000002', '2026-01-01 00:00:08+00'),
  ('f0000000-0000-0000-0000-0000000000f3', 'c1000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', '2026-01-01 00:00:09+00');

-- u1 が p1 にいいね。u1 が u2 をフォロー。
insert into public.likes (user_id, post_id) values
  ('c1000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001');
insert into public.follows (follower_id, followee_id) values
  ('c1000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000002');

-- ===== 未ログイン (anon) =====

set local role anon;
do $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
end $$;

select throws_ok(
  $$select * from public.get_user_posts('c2000000-0000-0000-0000-000000000002')$$,
  '42501', null,
  '未ログインでは get_user_posts を呼べない'
);

-- ===== ログイン済みの u1 =====

set local role authenticated;
do $$
begin
  perform set_config(
    'request.jwt.claims',
    '{"sub": "c1000000-0000-0000-0000-000000000001", "role": "authenticated"}',
    true
  );
end $$;

-- ----- フォロー中 (11) -----

select is(
  (select array_agg(entry_id order by entry_created_at desc, entry_id desc) from public.get_timeline(null, null, 50, true)),
  array[
    'f0000000-0000-0000-0000-0000000000b1',
    'f0000000-0000-0000-0000-0000000000a1',
    'f0000000-0000-0000-0000-0000000000f1',
    'f0000000-0000-0000-0000-000000000004',
    'f0000000-0000-0000-0000-000000000002'
  ]::uuid[],
  'フォロー中: フォローしている人 (u2) の投稿とリポストが、リポストした時刻で並ぶ'
);
select is(
  (select array_agg(entry_id) from public.get_timeline(null, null, 50, true)),
  (select array_agg(entry_id order by entry_created_at desc, entry_id desc) from public.get_timeline(null, null, 50, true)),
  'フォロー中: 返る順が (entry_created_at, entry_id) の降順'
);
select is(
  (select count(*)::int from public.get_timeline(null, null, 50, true) where entry_id in ('f0000000-0000-0000-0000-0000000000f2', 'f0000000-0000-0000-0000-0000000000f3')),
  0,
  'フォロー中: フォローしていない人 (u3) と自分 (u1) のリポストは出ない'
);

select is(
  (select id from public.get_timeline(null, null, 50, true) where entry_id = 'f0000000-0000-0000-0000-0000000000f1'),
  'f0000000-0000-0000-0000-000000000001'::uuid,
  'リポストのエントリ: id は元の投稿'
);
select is(
  (
    select row(entry_created_at, created_at, author_id, body, handle, avatar_url)::text
    from public.get_timeline(null, null, 50, true)
    where entry_id = 'f0000000-0000-0000-0000-0000000000f1'
  ),
  row(
    '2026-01-01 00:00:05+00'::timestamptz, '2026-01-01 00:00:01+00'::timestamptz,
    'c3000000-0000-0000-0000-000000000003'::uuid, 'p1 (u3)', 'entry_u3', 'c3000000-0000-0000-0000-000000000003/a.jpg'
  )::text,
  'リポストのエントリ: entry_created_at はリポストの時刻、投稿の列は元の投稿と作者'
);
select is(
  (
    select row(reposted_by_id, reposted_by_handle, reposted_by_display_name)::text
    from public.get_timeline(null, null, 50, true)
    where entry_id = 'f0000000-0000-0000-0000-0000000000f1'
  ),
  row('c2000000-0000-0000-0000-000000000002'::uuid, 'entry_u2', 'ユーザー2')::text,
  'リポストのエントリ: 見出しの列 (reposted_by_*) が埋まる'
);
select is(
  (
    select row(entry_id = id, entry_created_at = created_at, reposted_by_id, reposted_by_handle, reposted_by_display_name)::text
    from public.get_timeline(null, null, 50, true)
    where entry_id = 'f0000000-0000-0000-0000-000000000004'
  ),
  row(true, true, null::uuid, null::text, null::text)::text,
  '普通の投稿のエントリ: entry は投稿そのもので、reposted_by_* は null'
);

-- ----- 数と状態は元の投稿の値 (14) -----

select is(
  (
    select row(repost_count, reposted_by_me, liked_by_me, like_count)::text
    from public.get_timeline(null, null, 50, true)
    where entry_id = 'f0000000-0000-0000-0000-0000000000f1'
  ),
  row(2, true, true, 1)::text,
  'リポストのエントリ: repost_count・reposted_by_me・liked_by_me は元の投稿 (p1) の値'
);
select is(
  (
    select row(repost_count, reposted_by_me, liked_by_me)::text
    from public.get_timeline(null, null, 50, false)
    where id = 'f0000000-0000-0000-0000-000000000002'
  ),
  row(1, false, false)::text,
  '他人だけがリポストした投稿は reposted_by_me が false'
);

-- ----- 引用先 (quoted_*) -----

select is(
  (
    select row(quote_of, quoted_author_id, quoted_handle, quoted_display_name, quoted_avatar_url, quoted_body, quoted_created_at)::text
    from public.get_timeline(null, null, 50, true)
    where entry_id = 'f0000000-0000-0000-0000-0000000000b1'
  ),
  row(
    'f0000000-0000-0000-0000-000000000001'::uuid, 'c3000000-0000-0000-0000-000000000003'::uuid, 'entry_u3', 'ユーザー3',
    'c3000000-0000-0000-0000-000000000003/a.jpg', 'p1 (u3)', '2026-01-01 00:00:01+00'::timestamptz
  )::text,
  '引用のエントリ: quoted_* に引用先の投稿と作者が入る'
);
select ok(
  (
    select quoted_author_id is null and quoted_body is null and quoted_handle is null
    from public.get_timeline(null, null, 50, true)
    where entry_id = 'f0000000-0000-0000-0000-000000000004'
  ),
  '引用でない投稿は quoted_* が null'
);

-- ----- おすすめ (12) -----

select is(
  (select count(*)::int from public.get_timeline(null, null, 50, false) where entry_id <> id),
  0,
  'おすすめ: リポストのエントリは出ない'
);
select is(
  (select array_agg(entry_id order by entry_created_at desc, entry_id desc) from public.get_timeline(null, null, 50, false)),
  array[
    'f0000000-0000-0000-0000-0000000000b1',
    'f0000000-0000-0000-0000-0000000000a1',
    'f0000000-0000-0000-0000-000000000004',
    'f0000000-0000-0000-0000-000000000003',
    'f0000000-0000-0000-0000-000000000002',
    'f0000000-0000-0000-0000-000000000001'
  ]::uuid[],
  'おすすめ: 全員の投稿 (リポストを除く) が新しい順'
);

-- ----- カーソル (13) -----
-- フォロー中を 2 件ずつ。2 ページ目の境目は同じ時刻 (00:00:05) のリポスト f1 と投稿 p4。

select is(
  (select array_agg(entry_id) from public.get_timeline(null, null, 2, true)),
  array['f0000000-0000-0000-0000-0000000000b1', 'f0000000-0000-0000-0000-0000000000a1']::uuid[],
  'カーソル: ページ 1'
);
select is(
  (select array_agg(entry_id) from public.get_timeline('2026-01-01 00:00:06+00', 'f0000000-0000-0000-0000-0000000000a1', 1, true)),
  array['f0000000-0000-0000-0000-0000000000f1']::uuid[],
  'カーソル: 同じ時刻のエントリは entry_id の大きい方 (リポスト f1) が先'
);
select is(
  (select array_agg(entry_id) from public.get_timeline('2026-01-01 00:00:05+00', 'f0000000-0000-0000-0000-0000000000f1', 1, true)),
  array['f0000000-0000-0000-0000-000000000004']::uuid[],
  'カーソル: リポストのエントリの続きに、同じ時刻の投稿 p4 が欠落しない'
);
select is(
  (
    select array_agg(entry_id order by entry_created_at desc, entry_id desc) from (
      select * from public.get_timeline(null, null, 2, true)
      union all
      select * from public.get_timeline('2026-01-01 00:00:06+00', 'f0000000-0000-0000-0000-0000000000a1', 2, true)
      union all
      select * from public.get_timeline('2026-01-01 00:00:05+00', 'f0000000-0000-0000-0000-000000000004', 2, true)
    ) t
  ),
  array[
    'f0000000-0000-0000-0000-0000000000b1',
    'f0000000-0000-0000-0000-0000000000a1',
    'f0000000-0000-0000-0000-0000000000f1',
    'f0000000-0000-0000-0000-000000000004',
    'f0000000-0000-0000-0000-000000000002'
  ]::uuid[],
  'カーソル: リポストと投稿が混ざっても、ページをつなぐと重複も欠落もない'
);
select is(
  (select count(*)::int from public.get_timeline('2026-01-01 00:00:02+00', 'f0000000-0000-0000-0000-000000000002', 2, true)),
  0,
  'カーソル: 最後のエントリの続きは空'
);
-- 元の投稿 (p1, 00:00:01) より新しいリポスト (00:00:05) は、元の投稿の時刻ではなくリポストの時刻で切られる。
select is(
  (select count(*)::int from public.get_timeline('2026-01-01 00:00:04+00', null, 50, true) where entry_id = 'f0000000-0000-0000-0000-0000000000f1'),
  0,
  'カーソル: リポストは entry_created_at で比べる (元の投稿の created_at では比べない)'
);

-- ----- get_user_posts (15) -----

select is(
  (select array_agg(entry_id) from public.get_user_posts('c2000000-0000-0000-0000-000000000002', null, null, 50)),
  array[
    'f0000000-0000-0000-0000-0000000000b1',
    'f0000000-0000-0000-0000-0000000000f1',
    'f0000000-0000-0000-0000-000000000004',
    'f0000000-0000-0000-0000-000000000002'
  ]::uuid[],
  'get_user_posts: その人の投稿・引用・リポストが新しい順。リプライは出ない'
);
select is(
  (
    select row(id, reposted_by_handle)::text
    from public.get_user_posts('c2000000-0000-0000-0000-000000000002', null, null, 50)
    where entry_id = 'f0000000-0000-0000-0000-0000000000f1'
  ),
  row('f0000000-0000-0000-0000-000000000001'::uuid, 'entry_u2')::text,
  'get_user_posts: リポストのエントリは元の投稿を返し、見出しの列が埋まる'
);
select is(
  (select array_agg(entry_id) from public.get_user_posts('c3000000-0000-0000-0000-000000000003', null, null, 50)),
  array['f0000000-0000-0000-0000-0000000000f2', 'f0000000-0000-0000-0000-000000000001']::uuid[],
  'get_user_posts: フォローしていない人の一覧にも、その人のリポストが出る'
);
select is(
  (select array_agg(entry_id) from public.get_user_posts('c2000000-0000-0000-0000-000000000002', '2026-01-01 00:00:05+00', 'f0000000-0000-0000-0000-0000000000f1', 50)),
  array['f0000000-0000-0000-0000-000000000004', 'f0000000-0000-0000-0000-000000000002']::uuid[],
  'get_user_posts: カーソルの続き。同じ時刻の p4 が欠落しない'
);
select is(
  (select count(*)::int from public.get_user_posts('c2000000-0000-0000-0000-000000000002', null, null, 1)),
  1,
  'get_user_posts: p_limit で件数を絞れる'
);
select is(
  (select count(*)::int from public.get_user_posts('c2000000-0000-0000-0000-000000000002', null, null, 0)),
  1,
  'get_user_posts: p_limit が 0 以下でも、最低 1 件は返す'
);
select is(
  (select count(*)::int from public.get_user_posts(null)),
  0,
  'get_user_posts: p_author_id が null なら空'
);

-- ----- search_posts (16) -----

select is(
  (select array_agg(entry_id) from public.search_posts('p1')),
  array['f0000000-0000-0000-0000-000000000001']::uuid[],
  'search_posts: 元の投稿だけが出て、リポストのエントリは出ない'
);
select is(
  (select count(*)::int from public.search_posts('u') where entry_id <> id),
  0,
  'search_posts: どの検索語でもリポストのエントリは出ない'
);
select is(
  (select row(entry_id = id, entry_created_at = created_at, reposted_by_id)::text from public.search_posts('p4')),
  row(true, true, null::uuid)::text,
  'search_posts: entry は投稿そのもの'
);
select is(
  (select row(repost_count, reposted_by_me, quoted_body)::text from public.search_posts('quote')),
  row(0, false, 'p1 (u3)')::text,
  'search_posts: 数と状態、引用先の列も返す'
);

-- ----- 元の投稿の削除 -----

reset role;
delete from public.posts where id = 'f0000000-0000-0000-0000-000000000001';
set local role authenticated;

select is(
  (select count(*)::int from public.get_timeline(null, null, 50, true) where entry_id = 'f0000000-0000-0000-0000-0000000000f1'),
  0,
  '元の投稿を消すと、リポストのエントリも消える'
);
select ok(
  (
    select quote_of is null and quoted_author_id is null and quoted_body is null
    from public.get_timeline(null, null, 50, true)
    where entry_id = 'f0000000-0000-0000-0000-0000000000b1'
  ),
  '引用先を消すと、引用のエントリは残り quoted_* が null'
);

reset role;

select * from finish();

rollback;
