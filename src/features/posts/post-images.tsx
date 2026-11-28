import { View } from 'react-native';

import { RemoteImage } from '@/components/remote-image';
import type { PostMedia } from '@/features/posts/posts-api';

// 画像全体の高さの上限。縦長の写真 1 枚で画面が埋まらないようにする。
export const POST_IMAGES_MAX_HEIGHT = 510;
// 2 枚以上のときの、画像どうしの隙間 (gap-1)。
const GRID_GAP = 4;
// 2 枚以上は 2 列で、最大 2 段。1 段あたりの高さの上限。
const GRID_TILE_MAX_HEIGHT = (POST_IMAGES_MAX_HEIGHT - GRID_GAP) / 2;

type PostImageStyle = {
  width: '100%' | '49%';
  aspectRatio: number;
  maxHeight: number;
  borderRadius: number;
};

// expo-image は Web で <img> を出すため、accessibilityLabel が aria-label にならない。
// ラベルは View に付け、画像はその中いっぱいに広げる。
// 枠が元の縦横比より低くなったときは、contentFit="cover" で上下を切り取る。
function PostImage({ m, style }: { m: PostMedia; style: PostImageStyle }) {
  return (
    <View accessibilityRole="image" accessibilityLabel="投稿の画像" style={style}>
      <RemoteImage
        bucket="post-media"
        storageKey={m.storageKey}
        alt="投稿の画像"
        contentFit="cover"
        style={{ width: '100%', height: '100%', borderRadius: style.borderRadius }}
      />
    </View>
  );
}

// 投稿の画像。1 枚は横幅いっぱい・元の縦横比で、高さは上限まで。
// 2 枚以上は 2 列の正方形で並べ、全体の高さも上限に収める。
export function PostImages({ media }: { media: PostMedia[] }) {
  if (media.length === 0) return null;
  if (media.length === 1) {
    const [m] = media;
    return (
      <PostImage
        m={m}
        style={{
          width: '100%',
          aspectRatio: m.width / m.height,
          maxHeight: POST_IMAGES_MAX_HEIGHT,
          borderRadius: 12,
        }}
      />
    );
  }
  return (
    <View className="flex-row flex-wrap gap-1">
      {media.map((m) => (
        <PostImage
          key={m.storageKey}
          m={m}
          style={{ width: '49%', aspectRatio: 1, maxHeight: GRID_TILE_MAX_HEIGHT, borderRadius: 8 }}
        />
      ))}
    </View>
  );
}
