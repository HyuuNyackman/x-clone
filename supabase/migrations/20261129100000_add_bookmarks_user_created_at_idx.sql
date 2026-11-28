-- bookmarks に (user_id, created_at desc, post_id desc) の索引を足す (XCL-129)。
-- ブックマーク一覧のページ送り (XCL-128) は、本人の行を created_at・post_id の新しい順に
-- カーソルで読む。主キー (user_id, post_id) では並びが合わず、ページごとに本人の全行を
-- 並べ替えていたため。
-- bookmarks_post_id_idx は投稿を消したときの連鎖削除で使うので残す。
create index bookmarks_user_id_created_at_post_id_idx
  on public.bookmarks (user_id, created_at desc, post_id desc);
