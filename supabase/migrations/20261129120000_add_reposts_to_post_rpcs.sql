-- タイムライン・検索・ユーザーの投稿の RPC を「エントリ」の形にし、リポストを含める (XCL-176)。
-- 並びとカーソルの行 (entry_*) と、表示する投稿 (id など、リポストなら元の投稿) を分けて返す
-- (ADR-0040、設計メモ docs/design/repost-and-quote.md の 5.1・5.2)。
-- 既存の列名 (id, created_at など) は「表示する投稿」の意味のまま残す。
-- 引用先 (quoted_*) も先に入れる。is_quote / quoted_is_quote は XCL-177 で足す。
-- 戻り値の形が変わるので、drop して作り直し、権限を付け直す (ADR-0026)。security invoker のまま。
--
-- e = エントリの行 (リポスト行か、投稿そのもの)、c = 表示する投稿、q = 引用先。
-- 並びとカーソルは (e.created_at, e.id)。リポストはリポストした時刻で並ぶ。

drop function public.get_timeline(timestamptz, uuid, int, boolean);
drop function public.search_posts(text, timestamptz, uuid, int);

-- 「おすすめ」(p_following_only = false) はリポストを含めない (設計メモ 9.1)。
-- 「フォロー中」はフォローしている人 (e.author_id) の投稿とリポスト。自分の投稿・リポストは含めない (今と同じ)。
create function public.get_timeline(
  p_before_created_at timestamptz default null,
  p_before_id uuid default null,
  p_limit int default 20,
  p_following_only boolean default false
)
returns table (
  entry_id uuid,
  entry_created_at timestamptz,
  reposted_by_id uuid,
  reposted_by_handle text,
  reposted_by_display_name text,
  id uuid,
  author_id uuid,
  body text,
  reply_to uuid,
  quote_of uuid,
  created_at timestamptz,
  handle text,
  display_name text,
  avatar_url text,
  reply_count integer,
  like_count integer,
  liked_by_me boolean,
  repost_count integer,
  reposted_by_me boolean,
  quoted_author_id uuid,
  quoted_handle text,
  quoted_display_name text,
  quoted_avatar_url text,
  quoted_body text,
  quoted_created_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    e.id as entry_id,
    e.created_at as entry_created_at,
    rp.id as reposted_by_id,
    rp.handle as reposted_by_handle,
    rp.display_name as reposted_by_display_name,
    c.id,
    c.author_id,
    c.body,
    c.reply_to,
    c.quote_of,
    c.created_at,
    pr.handle,
    pr.display_name,
    pr.avatar_url,
    c.reply_count,
    c.like_count,
    exists (
      select 1 from public.likes l
      where l.post_id = c.id and l.user_id = (select auth.uid())
    ) as liked_by_me,
    c.repost_count,
    exists (
      select 1 from public.posts r
      where r.repost_of = c.id and r.author_id = (select auth.uid())
    ) as reposted_by_me,
    q.author_id as quoted_author_id,
    qp.handle as quoted_handle,
    qp.display_name as quoted_display_name,
    qp.avatar_url as quoted_avatar_url,
    q.body as quoted_body,
    q.created_at as quoted_created_at
  from public.posts e
  join public.posts c on c.id = coalesce(e.repost_of, e.id)
  join public.profiles pr on pr.id = c.author_id
  left join public.profiles rp on e.repost_of is not null and rp.id = e.author_id
  left join public.posts q on q.id = c.quote_of
  left join public.profiles qp on qp.id = q.author_id
  where (
      case
        when coalesce(p_following_only, false) then exists (
          select 1 from public.follows f
          where f.followee_id = e.author_id and f.follower_id = (select auth.uid())
        )
        else e.repost_of is null
      end
    )
    and (
      p_before_created_at is null
      or (e.created_at, e.id) < (p_before_created_at, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
    )
  order by e.created_at desc, e.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
$$;

-- ある人の投稿とリポスト (リプライは除く) を新しい順に返す。プロフィールの投稿タブ用 (設計メモ 9.2)。
create function public.get_user_posts(
  p_author_id uuid,
  p_before_created_at timestamptz default null,
  p_before_id uuid default null,
  p_limit int default 20
)
returns table (
  entry_id uuid,
  entry_created_at timestamptz,
  reposted_by_id uuid,
  reposted_by_handle text,
  reposted_by_display_name text,
  id uuid,
  author_id uuid,
  body text,
  reply_to uuid,
  quote_of uuid,
  created_at timestamptz,
  handle text,
  display_name text,
  avatar_url text,
  reply_count integer,
  like_count integer,
  liked_by_me boolean,
  repost_count integer,
  reposted_by_me boolean,
  quoted_author_id uuid,
  quoted_handle text,
  quoted_display_name text,
  quoted_avatar_url text,
  quoted_body text,
  quoted_created_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    e.id as entry_id,
    e.created_at as entry_created_at,
    rp.id as reposted_by_id,
    rp.handle as reposted_by_handle,
    rp.display_name as reposted_by_display_name,
    c.id,
    c.author_id,
    c.body,
    c.reply_to,
    c.quote_of,
    c.created_at,
    pr.handle,
    pr.display_name,
    pr.avatar_url,
    c.reply_count,
    c.like_count,
    exists (
      select 1 from public.likes l
      where l.post_id = c.id and l.user_id = (select auth.uid())
    ) as liked_by_me,
    c.repost_count,
    exists (
      select 1 from public.posts r
      where r.repost_of = c.id and r.author_id = (select auth.uid())
    ) as reposted_by_me,
    q.author_id as quoted_author_id,
    qp.handle as quoted_handle,
    qp.display_name as quoted_display_name,
    qp.avatar_url as quoted_avatar_url,
    q.body as quoted_body,
    q.created_at as quoted_created_at
  from public.posts e
  join public.posts c on c.id = coalesce(e.repost_of, e.id)
  join public.profiles pr on pr.id = c.author_id
  left join public.profiles rp on e.repost_of is not null and rp.id = e.author_id
  left join public.posts q on q.id = c.quote_of
  left join public.profiles qp on qp.id = q.author_id
  where e.author_id = p_author_id
    and e.reply_to is null
    and (
      p_before_created_at is null
      or (e.created_at, e.id) < (p_before_created_at, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
    )
  order by e.created_at desc, e.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
$$;

-- 検索はリポストを含めない。
create function public.search_posts(
  p_query text,
  p_before_created_at timestamptz default null,
  p_before_id uuid default null,
  p_limit int default 20
)
returns table (
  entry_id uuid,
  entry_created_at timestamptz,
  reposted_by_id uuid,
  reposted_by_handle text,
  reposted_by_display_name text,
  id uuid,
  author_id uuid,
  body text,
  reply_to uuid,
  quote_of uuid,
  created_at timestamptz,
  handle text,
  display_name text,
  avatar_url text,
  reply_count integer,
  like_count integer,
  liked_by_me boolean,
  repost_count integer,
  reposted_by_me boolean,
  quoted_author_id uuid,
  quoted_handle text,
  quoted_display_name text,
  quoted_avatar_url text,
  quoted_body text,
  quoted_created_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    e.id as entry_id,
    e.created_at as entry_created_at,
    rp.id as reposted_by_id,
    rp.handle as reposted_by_handle,
    rp.display_name as reposted_by_display_name,
    c.id,
    c.author_id,
    c.body,
    c.reply_to,
    c.quote_of,
    c.created_at,
    pr.handle,
    pr.display_name,
    pr.avatar_url,
    c.reply_count,
    c.like_count,
    exists (
      select 1 from public.likes l
      where l.post_id = c.id and l.user_id = (select auth.uid())
    ) as liked_by_me,
    c.repost_count,
    exists (
      select 1 from public.posts r
      where r.repost_of = c.id and r.author_id = (select auth.uid())
    ) as reposted_by_me,
    q.author_id as quoted_author_id,
    qp.handle as quoted_handle,
    qp.display_name as quoted_display_name,
    qp.avatar_url as quoted_avatar_url,
    q.body as quoted_body,
    q.created_at as quoted_created_at
  from public.posts e
  join public.posts c on c.id = coalesce(e.repost_of, e.id)
  join public.profiles pr on pr.id = c.author_id
  left join public.profiles rp on e.repost_of is not null and rp.id = e.author_id
  left join public.posts q on q.id = c.quote_of
  left join public.profiles qp on qp.id = q.author_id
  where e.repost_of is null
    and char_length(btrim(coalesce(p_query, ''))) >= 1
    and e.body ilike '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    and (
      p_before_created_at is null
      or (e.created_at, e.id) < (p_before_created_at, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
    )
  order by e.created_at desc, e.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
$$;

revoke execute on function public.get_timeline(timestamptz, uuid, int, boolean) from public, anon;
grant execute on function public.get_timeline(timestamptz, uuid, int, boolean) to authenticated;
revoke execute on function public.get_user_posts(uuid, timestamptz, uuid, int) from public, anon;
grant execute on function public.get_user_posts(uuid, timestamptz, uuid, int) to authenticated;
revoke execute on function public.search_posts(text, timestamptz, uuid, int) from public, anon;
grant execute on function public.search_posts(text, timestamptz, uuid, int) to authenticated;
