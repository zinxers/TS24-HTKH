import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const src = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx') && !f.includes('.test.'));
/** Thẻ mở của `tag` trong mã nguồn (kể cả thuộc tính trải nhiều dòng). */
const opens = (text: string, tag: string) => [...text.matchAll(new RegExp(`<${tag}(?=[\\s>/])(?:\\{[^{}]*(?:\\{[^{}]*\\}[^{}]*)*\\}|[^>{])*>`, 'g'))].map((m) => m[0]);
const tables = files.map((f) => ({ file: relative('.', f), text: readFileSync(join(src, f), 'utf8') })).filter((x) => x.text.includes('<table'));

describe('bảng đọc được bằng trình đọc màn hình', () => {
  it('tìm thấy các bảng', () => expect(tables.length).toBeGreaterThan(10));

  it.each(tables)('$file: mọi bảng có tên, mọi <th> có scope', ({ text }) => {
    for (const t of opens(text, 'table')) expect(t).toContain('aria-label');
    for (const th of opens(text, 'th')) expect(th).toContain('scope=');
  });
});
