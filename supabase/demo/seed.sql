-- スクリーンショットとデモ動画のための、架空のユーザーと投稿。ローカルの Supabase にだけ入れる。
-- supabase/seed.sql ではなくここに置くのは、`supabase start` や E2E・DB テストに混ざらないようにするため。
-- 入れ方は scripts/demo/seed.sh。本番の Supabase には入れない。
--
-- ログインできるのは demo@example.com (パスワードは demo-password-123)。他は表示用のユーザー。

do $$
declare
  pw text := crypt('demo-password-123', gen_salt('bf'));
  u record;
  now_ timestamptz := now();
  p_hello uuid;
  p_ts uuid;
  p_rls uuid;
  p_cat uuid;
  p_coffee uuid;
  me uuid;
  mika uuid;
  ken uuid;
  sora uuid;
  rin uuid;
  tomo uuid;
begin
  -- (id, email, handle, 表示名, 自己紹介)
  for u in
    select * from (values
      ('00000000-0000-4000-8000-000000000001'::uuid, 'demo@example.com', 'demo', 'デモ', 'x-clone のデモ用アカウントです。'),
      ('00000000-0000-4000-8000-000000000002'::uuid, 'mika@example.com', 'mika_dev', 'Mika', 'フロントエンドを書いています。猫が好き。'),
      ('00000000-0000-4000-8000-000000000003'::uuid, 'ken@example.com', 'ken_db', 'Ken', 'Postgres と RLS の話をよくします。'),
      ('00000000-0000-4000-8000-000000000004'::uuid, 'sora@example.com', 'sora_cafe', 'Sora', '週末はコーヒーとコードと散歩。'),
      ('00000000-0000-4000-8000-000000000005'::uuid, 'rin@example.com', 'rin_mobile', 'Rin', 'React Native と Expo。小さなアプリを作っています。'),
      ('00000000-0000-4000-8000-000000000006'::uuid, 'tomo@example.com', 'tomo_ops', 'Tomo', 'CI と自動化が趣味です。')
    ) as t(id, email, handle, display_name, bio)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) values (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email, pw, now_,
      '{"provider":"email","providers":["email"]}', jsonb_build_object('name', u.display_name), now_, now_,
      '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (
      gen_random_uuid(), u.id, u.id::text, 'email',
      jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), now_, now_, now_
    );
    -- サインアップのトリガーが初期 handle で作った行を、表示用の値に直す。
    update public.profiles set handle = u.handle, display_name = u.display_name, bio = u.bio where id = u.id;
  end loop;

  me := '00000000-0000-4000-8000-000000000001';
  mika := '00000000-0000-4000-8000-000000000002';
  ken := '00000000-0000-4000-8000-000000000003';
  sora := '00000000-0000-4000-8000-000000000004';
  rin := '00000000-0000-4000-8000-000000000005';
  tomo := '00000000-0000-4000-8000-000000000006';

  -- フォロー: デモは mika・ken・sora をフォローし、mika・ken・rin から返される。
  insert into public.follows (follower_id, followee_id, created_at) values
    (me, mika, now_ - interval '6 days'), (me, ken, now_ - interval '6 days'), (me, sora, now_ - interval '5 days'),
    (mika, me, now_ - interval '5 days'), (ken, me, now_ - interval '4 days'), (rin, me, now_ - interval '3 days'),
    (mika, ken, now_ - interval '6 days'), (ken, mika, now_ - interval '6 days'), (sora, mika, now_ - interval '5 days'),
    (rin, mika, now_ - interval '4 days'), (tomo, ken, now_ - interval '4 days'), (rin, ken, now_ - interval '3 days');

  -- 投稿 (新しい順に見えるよう、時刻をずらす)
  insert into public.posts (id, author_id, body, created_at) values
    (gen_random_uuid(), tomo, 'main への push だけ本番に出す運用にしたら、夜中のデプロイが怖くなくなった。', now_ - interval '2 days 3 hours'),
    (gen_random_uuid(), rin, 'Expo Router のファイルベースのルーティング、慣れると本当に楽。画面を足すのがファイルを足すだけ。', now_ - interval '1 day 20 hours');

  insert into public.posts (id, author_id, body, created_at) values
    (gen_random_uuid(), mika, 'ダークモードに対応したら、夜に自分のアプリを触るのが楽しくなった。', now_ - interval '1 day 8 hours')
  returning id into p_hello;

  insert into public.posts (id, author_id, body, created_at) values
    (gen_random_uuid(), ken, 'RLS は「全部閉じて、必要なものだけ開ける」から始めると考えやすい。テーブルを作ったら、GRANT とポリシーを同じ migration に書く。', now_ - interval '22 hours')
  returning id into p_rls;

  insert into public.posts (id, author_id, body, created_at) values
    (gen_random_uuid(), sora, '今日の一杯。浅煎りのエチオピア、酸味がきれい。', now_ - interval '14 hours')
  returning id into p_coffee;

  insert into public.posts (id, author_id, body, created_at) values
    (gen_random_uuid(), ken, 'タイムラインは (created_at, id) のカーソルで返すと、投稿が増えても重複も抜けも出ない。OFFSET はやめた。', now_ - interval '9 hours')
  returning id into p_ts;

  insert into public.posts (id, author_id, body, created_at) values
    (gen_random_uuid(), me, 'x-clone のデモです。Expo と Supabase で作っています。投稿、いいね、リポスト、引用、通知、検索まで動きます。', now_ - interval '5 hours')
  returning id into p_cat;

  -- リプライ
  insert into public.posts (author_id, body, reply_to, created_at) values
    (mika, 'わかる。ポリシーを後から足すより、最初に閉じておく方が安心。', p_rls, now_ - interval '20 hours'),
    (me, '同じ migration に書く、をルールにしました。', p_rls, now_ - interval '19 hours'),
    (rin, 'カーソル方式、無限スクロールと相性がいいですよね。', p_ts, now_ - interval '8 hours'),
    (ken, '見てくれてありがとう。リプライも動いています。', p_cat, now_ - interval '4 hours'),
    (mika, 'デモ、サクサク動いてる！', p_cat, now_ - interval '3 hours');

  -- 引用とリポスト
  insert into public.posts (author_id, body, quote_of, created_at) values
    (me, 'この考え方、ポートフォリオのアプリでも守っています。', p_rls, now_ - interval '18 hours'),
    (rin, '浅煎り、飲みたくなってきた。', p_coffee, now_ - interval '12 hours');
  insert into public.posts (author_id, repost_of, created_at) values
    (me, p_ts, now_ - interval '7 hours'),
    (sora, p_hello, now_ - interval '1 day'),
    (mika, p_cat, now_ - interval '2 hours');

  -- いいね (カウンタはトリガーが更新する)
  insert into public.likes (user_id, post_id, created_at) values
    (me, p_rls, now_ - interval '21 hours'), (me, p_hello, now_ - interval '1 day'), (me, p_coffee, now_ - interval '13 hours'),
    (mika, p_rls, now_ - interval '21 hours'), (sora, p_rls, now_ - interval '20 hours'), (rin, p_rls, now_ - interval '19 hours'),
    (tomo, p_rls, now_ - interval '18 hours'), (mika, p_ts, now_ - interval '8 hours'), (rin, p_ts, now_ - interval '8 hours'),
    (ken, p_cat, now_ - interval '4 hours'), (mika, p_cat, now_ - interval '3 hours'), (sora, p_cat, now_ - interval '2 hours'),
    (ken, p_hello, now_ - interval '1 day'), (tomo, p_coffee, now_ - interval '10 hours');

  -- ブックマーク
  insert into public.bookmarks (user_id, post_id, created_at) values
    (me, p_rls, now_ - interval '20 hours'), (me, p_ts, now_ - interval '6 hours');
end;
$$;
