import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(dir).filter((f) => f.endsWith('.css'));
const css = (name: string) => readFileSync(join(dir, name), 'utf8');

describe('kính mờ', () => {
  // Lightningcss gộp cặp viết tay thành chỉ bản -webkit-, Chrome mới bỏ qua → mất blur.
  it.each(files)('%s không viết tay -webkit-backdrop-filter', (f) => {
    expect(css(f)).not.toContain('-webkit-backdrop-filter');
  });

  // --card trong suốt: cột dính phải đặc để chữ cuộn ngang không hiện xuyên qua.
  it.each(['reports.css', 'schedule.css', 'team.css', 'evaluation.css'])('%s: ô sticky không dùng nền --card', (f) => {
    const sticky = css(f)
      .split('}')
      .filter((r) => r.includes('position: sticky'));
    expect(sticky.length).toBeGreaterThan(0);
    for (const r of sticky) expect(r).not.toContain('var(--card)');
  });
});

describe('đăng nhập chuyển động', () => {
  const l = css('login.css');
  it('viền sáng xoay 3 vòng rồi dừng bằng @property góc, mảnh kính trôi, vệt sáng lướt một lần', () => {
    expect(l).toMatch(/@property --rim-angle/);
    expect(l).toMatch(/\.login-rim[^{]*\{[^}]*animation:[^;]*rimSpin 10s linear 3;/);
    expect(l).toMatch(/\.login-shard\.tl[^{]*\{[^}]*animation:[^;]*shardFloat/);
    expect(l).toMatch(/\.login-sheen::before[^{]*\{[^}]*animation:[^;]*sheenSweep[^;]*1\.5s/);
    // chỉ dựng lớp 3D khi đang rê chuột, thẻ phẳng không nhòe chữ
    expect(l).toMatch(/\.login-card\[data-tilt\][^{]*\{[^}]*perspective\(1200px\) rotateX\(var\(--rx/);
  });
  it('giảm chuyển động: tắt viền xoay, trôi, vệt sáng và nghiêng', () => {
    const rm = l.slice(l.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    for (const s of ['.login-rim', '.login-shard.tl', '.login-shard.br', '.login-sheen::before']) expect(rm).toContain(s);
    expect(rm).toMatch(/animation:\s*none/);
  });
});
