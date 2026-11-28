import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { POST_IMAGES_MAX_HEIGHT, PostImages } from '@/features/posts/post-images';
import type { PostMedia } from '@/features/posts/posts-api';

const media = (n: number, width = 1000, height = 1000): PostMedia[] =>
  Array.from({ length: n }, (_, i) => ({ storageKey: `u1/p1/${i}.jpg`, width, height }));

// 枠の View (accessibilityRole="image") の style を取り出す。
const frames = () =>
  screen
    .getAllByLabelText('投稿の画像')
    .filter((el) => el.props.accessibilityRole === 'image')
    .map((el) => StyleSheet.flatten(el.props.style));

describe('PostImages', () => {
  it('画像が無ければ何も出さない', async () => {
    await render(<PostImages media={[]} />);
    expect(screen.queryByLabelText('投稿の画像')).toBeNull();
  });

  it('1:3 の縦長の画像は、横幅いっぱいで高さを上限で抑える', async () => {
    await render(<PostImages media={media(1, 1000, 3000)} />);
    const [style] = frames();
    expect(style.width).toBe('100%');
    expect(style.aspectRatio).toBeCloseTo(1 / 3);
    expect(style.maxHeight).toBe(POST_IMAGES_MAX_HEIGHT);
    expect(POST_IMAGES_MAX_HEIGHT).toBe(510);
  });

  it('1:3 の画像は、上限を超えた分を切り取る (cover)', async () => {
    await render(<PostImages media={media(1, 1000, 3000)} />);
    const frame = screen.toJSON() as { children: { props: Record<string, unknown> }[] };
    const image = frame.children[0];
    expect(image.props.contentFit).toBe('cover');
    expect(image.props.style).toMatchObject({ width: '100%', height: '100%' });
  });

  it('16:9 の横長の画像は、横幅いっぱいで元の縦横比 (高さは幅 × 9/16)', async () => {
    await render(<PostImages media={media(1, 1600, 900)} />);
    const [style] = frames();
    expect(style.width).toBe('100%');
    expect(style.aspectRatio).toBeCloseTo(16 / 9);
    // 中央の列 (最大 600px) の幅なら、高さ 600 × 9/16 = 337.5 は上限に届かない。
    expect(600 / style.aspectRatio).toBeLessThan(style.maxHeight);
  });

  it.each([2, 4])('%i 枚は 2 列の正方形で並べ、全体の高さが上限に収まる', async (n) => {
    await render(<PostImages media={media(n, 1000, 3000)} />);
    const styles = frames();
    expect(styles).toHaveLength(n);
    const rows = Math.ceil(n / 2);
    for (const style of styles) {
      expect(style.width).toBe('49%');
      expect(style.aspectRatio).toBe(1);
      expect(style.maxHeight * rows + 4 * (rows - 1)).toBeLessThanOrEqual(POST_IMAGES_MAX_HEIGHT);
    }
  });
});
