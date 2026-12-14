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
  it.each(['reports.css', 'schedule.css', 'team.css'])('%s: ô sticky không dùng nền --card', (f) => {
    const sticky = css(f)
      .split('}')
      .filter((r) => r.includes('position: sticky'));
    expect(sticky.length).toBeGreaterThan(0);
    for (const r of sticky) expect(r).not.toContain('var(--card)');
  });
});
