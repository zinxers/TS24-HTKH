import { describe, expect, it } from 'vitest';
import nextConfig from './next.config';

describe('next.config', () => {
  it('ảnh nền được trình duyệt giữ lâu dài', async () => {
    expect(await nextConfig.headers!()).toContainEqual({
      source: '/bg/:file*.webp',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    });
  });
});
