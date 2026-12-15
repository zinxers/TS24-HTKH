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
    expect(m).toMatch(/--t-rise:\s*700ms/);
    expect(m).toMatch(/--rise-y:\s*12px/);
    expect(m).toMatch(/@keyframes rise\b/);
    expect(m).toMatch(/\.view-enter > \*/);
  });

  it('keyframes kính mờ theo mẫu', () => {
    const m = css('motion.css');
    for (const k of ['cardIn', 'tileIn', 'rowIn', 'wordIn', 'popIn', 'railRise', 'dockIn', 'modalIn', 'toastIn', 'fade'])
      expect(m).toMatch(new RegExp(`@keyframes ${k}\\b`));
    expect(m).toMatch(/\.rail\s*\{[^}]*railRise/);
    expect(m).toMatch(/\.dock\s*\{[^}]*dockIn/);
  });

  it('danh sách, biểu đồ, dòng báo có hiệu ứng; không áp cho bảng nhập', () => {
    const m = css('motion.css');
    for (const sel of ['.stat-row', '.team-cards', '.home-stats', '.team-table', '.sum-table', '.rate-table', '.rep-table', '.rc-table', '.accounts-table', '.sent-table'])
      expect(m).toContain(sel);
    expect(m).not.toMatch(/entry-table|sch-table|ts24/);
    expect(m).toMatch(/@keyframes draw\b/);
    expect(m).toMatch(/@keyframes grow-x\b/);
    expect(m).toMatch(/\.banner-error\s*\{[^}]*banner-in/);
  });

  it('giảm chuyển động: bớt di chuyển, không tắt hết', () => {
    const m = css('motion.css');
    const rm = m.slice(m.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(rm).toMatch(/--rise-y:\s*0(px)?/);
    expect(rm).toMatch(/--t-rise:\s*200ms/);
    expect(rm).toMatch(/\.spinner[^{]*\{[^}]*2\.4s/);
    expect(css('shell.css')).not.toMatch(/animation:\s*none\s*!important/);
  });

  it('giảm chuyển động: hover/active không phóng, không xoay', () => {
    const m = css('motion.css');
    const rm = m.slice(m.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    for (const s of ['.rail a:hover', '.ask:active', '.round:hover', '.round:active', '.dialog-x:hover', '.btn:active']) expect(rm).toContain(s);
    expect(rm).toMatch(/transform:\s*none/);
  });

  it('không lấn hiệu ứng riêng: hộp thoại, dòng vừa đổi', () => {
    const m = css('motion.css');
    // Độ trễ lần lượt có độ ưu tiên cao hơn dialog[open]: hộp thoại phải đứng ngoài.
    for (const rule of m.match(/\.view-enter > [^{,]*:nth-child[^{,]*/g) ?? []) expect(rule).toContain(':not(dialog)');
    // tr.flash (accounts.css) thua bộ chọn bảng: motion.css phải gắn lại sau khối lần lượt.
    expect(m.indexOf('tr.flash')).toBeGreaterThan(m.lastIndexOf('tbody > tr:nth-child'));
  });
});
