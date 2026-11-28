-- 引用の DB (XCL-177)。元の投稿が消えても「引用だった」と分かるよう、作成時に印 (is_quote) を立てる。
-- ADR-0041、設計メモ docs/design/repost-and-quote.md の 4.1・4.5・5.2。画面は XCL-148。

-- ===== 1. is_quote =====
alter table public.posts add column is_quote boolean not null default false;

-- 既存の引用 (quote_of がある行) を埋めてから check を付ける。
update public.posts set is_quote = true where quote_of is not null;

alter table public.posts add constraint posts_quote_flag_check check (quote_of is null or is_quote);

-- 元の投稿を消すときの on delete set null を速くする。
create index posts_quote_of_idx on public.posts (quote_of) where quote_of is not null;

-- ===== 2. 作成時に印を立てる =====
-- validate_post_reference (XCL-175) に、is_quote を立てる処理を足す。クライアントの値は使わない。
-- before insert なので、RLS の with check はここで上書きした後の値で判定される。
-- posts には update の GRANT がないので、作成後に is_quote は変わらない。
create or replace function public.validate_post_reference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.posts p
    where p.id in (new.reply_to, new.quote_of, new.repost_of)
      and p.repost_of is not null
  ) then
    raise exception 'リポストの行は、リプライ・引用・リポストの参照先にできません'
      using errcode = 'check_violation';
  end if;
  new.is_quote := new.quote_of is not null;
  return new;
end;
$$;

-- ===== 3. 引用の通知 =====
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like', 'reply', 'follow', 'repost', 'quote'));

-- 元の投稿の作者に通知する。post_id は引用の投稿 (リプライと同じ)。自分の投稿の引用は通知しない。
-- 引用を消したときは post_id の on delete cascade で通知も消える。元の投稿が消えても通知は残る。
create function public.notify_on_quote()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.quote_of is not null then
    insert into public.notifications (user_id, type, actor_id, post_id)
    select p.author_id, 'quote', new.author_id, new.id
    from public.posts p
    where p.id = new.quote_of and p.author_id <> new.author_id;
  end if;
  return new;
end;
$$;

revoke execute on function public.notify_on_quote() from public, anon, authenticated;

create trigger on_quote_notify
  after insert on public.posts
  for each row execute function public.notify_on_quote();

-- ===== 4. RPC に is_quote を足す =====
-- 戻り値の形が変わるので、drop して作り直し、権限を付け直す (ADR-0026)。
-- 元が消えた引用は quote_of = null・quoted_* = null・is_quote = true になる。
drop function public.get_timeline(timestamptz, uuid, int, boolean);
drop function public.search_posts(text, timestamptz, uuid, int);
drop function public.get_user_posts(uuid, timestamptz, uuid, int);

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
  is_quote boolean,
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
  quoted_created_at timestamptz,
  quoted_is_quote boolean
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
    c.is_quote,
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
    q.created_at as quoted_created_at,
    q.is_quote as quoted_is_quote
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
  is_quote boolean,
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
  quoted_created_at timestamptz,
  quoted_is_quote boolean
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
    c.is_quote,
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
    q.created_at as quoted_created_at,
    q.is_quote as quoted_is_quote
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
  is_quote boolean,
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
  quoted_created_at timestamptz,
  quoted_is_quote boolean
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
    c.is_quote,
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
    q.created_at as quoted_created_at,
    q.is_quote as quoted_is_quote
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
