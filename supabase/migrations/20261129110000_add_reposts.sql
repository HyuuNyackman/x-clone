-- リポストの DB (XCL-175)。リポストは posts の行のまま扱う (ADR-0039、設計メモ docs/design/repost-and-quote.md の 4.1・4.2・4.4・4.5)。
-- 二重リポストの防止、リポスト数のカウンタ、参照先の検査、リポストの通知を入れる。
-- RPC (get_timeline など) は変えない (XCL-176)。

-- ===== 1. 既存の重複リポストの掃除 =====
-- 一意インデックスを作る前に、同じ人の同じ投稿へのリポストは、いちばん古い 1 件だけを残す。
-- 今はリポストを作る画面がないので、ふつうは 0 件。
delete from public.posts p
using public.posts q
where p.repost_of is not null
  and q.repost_of = p.repost_of
  and q.author_id = p.author_id
  and (q.created_at, q.id) < (p.created_at, p.id);

-- ===== 2. インデックス =====
-- 二重リポストの防止。RPC の reposted_by_me の exists にも使う。
create unique index posts_repost_once_idx on public.posts (author_id, repost_of) where repost_of is not null;
-- 元の投稿を消すときの連鎖削除と、元の投稿からの逆引き用。
create index posts_repost_of_idx on public.posts (repost_of) where repost_of is not null;

-- ===== 3. リポスト数のカウンタ =====
alter table public.posts add column repost_count integer not null default 0;
alter table public.posts add constraint posts_repost_count_nonnegative check (repost_count >= 0);

-- 既存のリポストの数を埋める (ふつうは 0 件)。
update public.posts p
set repost_count = r.n
from (
  select repost_of, count(*)::int as n
  from public.posts
  where repost_of is not null
  group by repost_of
) r
where p.id = r.repost_of;

-- 作成時にカウンタを偽れないよう、作成ポリシーに repost_count = 0 を足す。
drop policy "posts_insert_own" on public.posts;
create policy "posts_insert_own"
  on public.posts for insert
  to authenticated
  with check (
    (select auth.uid()) = author_id
    and like_count = 0
    and reply_count = 0
    and repost_count = 0
  );

-- カウンタ更新。authenticated には posts の update 権限が無いので security definer で動かす。
-- 元の投稿の削除で連鎖削除されるリポスト行でも動くが、元の行はもう無いので update は 0 件で済む。
create function public.update_post_repost_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.repost_of is not null then
      update public.posts set repost_count = repost_count + 1 where id = new.repost_of;
    end if;
    return new;
  else
    if old.repost_of is not null then
      update public.posts set repost_count = greatest(repost_count - 1, 0) where id = old.repost_of;
    end if;
    return old;
  end if;
end;
$$;

revoke execute on function public.update_post_repost_count() from public, anon, authenticated;

create trigger on_repost_changed
  after insert or delete on public.posts
  for each row execute function public.update_post_repost_count();

-- ===== 4. 参照先の検査 =====
-- リプライ・引用・リポストの参照先がリポスト行なら拒否する (リポストのリポストなどを作らせない)。
-- 行の種類は作成後に変わらない (posts に update の GRANT がない) ので、insert のときだけ見れば足りる。
-- 参照先が無いときは何もしない (外部キーが 23503 で拒否する)。
-- エラーコードは 23514 (check_violation)。制約の違反として扱う。
create function public.validate_post_reference()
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
  return new;
end;
$$;

revoke execute on function public.validate_post_reference() from public, anon, authenticated;

create trigger on_post_validate_reference
  before insert on public.posts
  for each row execute function public.validate_post_reference();

-- ===== 5. リポストの通知 =====
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like', 'reply', 'follow', 'repost'));

-- 元の投稿の作者に通知する。post_id は元の投稿 (いいねと同じ)。自分の投稿のリポストは通知しない。
-- 取り消し (リポスト行の delete) で通知も消す。元の投稿が消えたときは post_id の cascade でも消える。
-- authenticated には notifications の insert / delete 権限が無いので security definer で動かす。
create function public.notify_on_repost()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.repost_of is not null then
      insert into public.notifications (user_id, type, actor_id, post_id)
      select p.author_id, 'repost', new.author_id, new.repost_of
      from public.posts p
      where p.id = new.repost_of and p.author_id <> new.author_id;
    end if;
    return new;
  else
    if old.repost_of is not null then
      delete from public.notifications
      where type = 'repost' and actor_id = old.author_id and post_id = old.repost_of;
    end if;
    return old;
  end if;
end;
$$;

revoke execute on function public.notify_on_repost() from public, anon, authenticated;

create trigger on_repost_notify
  after insert or delete on public.posts
  for each row execute function public.notify_on_repost();
