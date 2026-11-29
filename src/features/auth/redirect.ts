import { Platform } from 'react-native';

// 認証メールのリンクが戻る先。Supabase の Redirect URLs に許可されている必要がある。
//
// Web: いま開いている origin に戻す。本番・PR の Preview・手元の開発サーバーのどれでも、開いた場所に戻る。
// ネイティブ: 渡さない (undefined)。リンクは Supabase の Site URL (Web 版) に戻り、確認や再設定は Web で済ませる。
//   Expo Go の URL (exp://...) は安定せず、認証の戻り先にできないため。アプリに戻すのは、開発ビルドで
//   スキーム (x-clone://) を使えるようにしてからにする。
export function authRedirectUrl(path = '/'): string | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
  return new URL(path, window.location.origin).toString();
}
