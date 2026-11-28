import { Text, View } from 'react-native';

// 失敗の文を 1 か所にまとめて出す部品。各画面は失敗のもと (クエリやミューテーションの error) を並べて渡す。
// - kind="load": 一覧や画面のデータを読み込めなかった。文だけを、今までと同じ形で出す。
// - kind="action": いいね・ブックマーク・フォロー・削除などの操作が失敗した。見出しつきの枠にまとめる。
// 同じ文は 1 回だけ出す。失敗がなければ何も描かない。
// 描画の例外 (白い画面になるもの) は、この部品ではなく ErrorBoundary (error-screen.tsx) が受け止める。
export type ErrorSource = { message: string } | string | null | undefined | false;

type Props = {
  kind: 'load' | 'action';
  errors: readonly ErrorSource[];
  testID?: string;
};

// 空の文を外し、同じ文を 1 つにまとめる (順番は最初に出た順)。
export function uniqueMessages(errors: readonly ErrorSource[]): string[] {
  const messages = errors
    .map((error) => (typeof error === 'string' ? error : error ? error.message : ''))
    .filter((message) => message.length > 0);
  return [...new Set(messages)];
}

export function ErrorMessages({ kind, errors, testID }: Props) {
  const messages = uniqueMessages(errors);
  if (messages.length === 0) return null;

  if (kind === 'load') {
    return (
      <View
        testID={testID ?? 'load-errors'}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        className="px-4 py-3"
      >
        {messages.map((message) => (
          <Text key={message} className="text-sm text-danger">
            {message}
          </Text>
        ))}
      </View>
    );
  }

  return (
    <View
      testID={testID ?? 'action-errors'}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className="mx-4 my-2 gap-1 rounded-xl border border-danger px-4 py-3"
    >
      <Text className="text-sm font-bold text-danger">操作できませんでした</Text>
      {messages.map((message) => (
        <Text key={message} className="text-sm text-danger">
          {message}
        </Text>
      ))}
    </View>
  );
}
