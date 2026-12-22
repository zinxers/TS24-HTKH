import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = dirname(fileURLToPath(import.meta.url));
const FILES = readdirSync(dir).filter((f) => f.endsWith('.css'));

// px được phép giữ, lý do ở DESIGN.md mục Typography.
const ALLOWED = [
  ['team.css', '10px'], // .trend .n ở ≤640px: 12 cột 22px
  ['login.css', '32px'], // tiêu đề đăng nhập (login-title)
];

/** `file:dòng khai báo` của mọi cỡ chữ, bo góc viết bằng px. */
function pxDeclarations(file: string): string[] {
  const text = readFileSync(join(dir, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  return [...text.matchAll(/(?<![\w-])(font-size|font|border(?:-[a-z]+)*-radius)\s*:\s*([^;}]*)/g)]
    // Khung viền 1.25px: phần tử con sát mép bo nhỏ hơn thẻ 1px.
    .filter((m) => /\dpx/.test(m[2]!.replaceAll('calc(var(--r-card) - 1px)', '')))
    .map((m) => ({ line: text.slice(0, m.index).split('\n').length, decl: `${m[1]}: ${m[2]!.trim()}` }))
    .filter(({ decl }) => !ALLOWED.some(([f, d]) => f === file && decl === `font-size: ${d}`))
    .map(({ line, decl }) => `${file}:${line} ${decl}`);
}

describe('thang cỡ chữ và bo góc', () => {
  it.each(FILES)('%s dùng token --fs-*, --r-*', (file) => {
    expect(pxDeclarations(file)).toEqual([]);
  });

  it('mọi token --fs-*, --r-* đang dùng đều được khai báo ở globals.css', () => {
    const root = readFileSync(join(dir, 'globals.css'), 'utf8');
    const used = FILES.flatMap((f) => [...readFileSync(join(dir, f), 'utf8').matchAll(/var\((--(?:fs|r)-[a-z]+)\)/g)].map((m) => m[1]!));
    expect(used.length).toBeGreaterThan(0);
    expect([...new Set(used)].filter((t) => !root.includes(`  ${t}: `))).toEqual([]);
  });
});
