import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// CSS không chạy trong jsdom: kiểm các quy tắc chuyển động bằng cách đọc file.
const dir = dirname(fileURLToPath(import.meta.url));
const css = (name: string) => readFileSync(join(dir, name), 'utf8');

describe('motion.css', () => {
  it('có token và view-enter', () => {
    const m = css('motion.css');
    expect(m).toMatch(/--t-rise:\s*450ms/);
    expect(m).toMatch(/--rise-y:\s*20px/);
    expect(m).toMatch(/@keyframes rise\b/);
    expect(m).toMatch(/\.view-enter > \*/);
  });
});
