// 引用の判定と文 (Supabase に依存しない。カードや画面から読んでも、テストで supabase を読まない)。

// 引用先が消えた引用 (is_quote and quote_of is null、ADR-0041)。
export type DeletedQuote = { deleted: true };

// 元の投稿が消えたときの文。埋め込みと、送信の時点で FK 違反 (23503) になったときに出す。
export const QUOTE_DELETED_MESSAGE = '元の投稿は削除されました';

export function isDeletedQuote(quote: object | null): quote is DeletedQuote {
  return quote !== null && 'deleted' in quote;
}
