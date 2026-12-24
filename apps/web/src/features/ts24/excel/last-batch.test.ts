import { TS24_CREATE_UNSURE_MSG } from '@ts24-htkh/shared';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { excelDups, type ExcelRow } from './excel-status';
import { claimWaiting, clearLastBatch, loadLastBatch, saveLastBatch } from './last-batch';

const KEY = 'ts24-htkh:ts24-last-batch:u1';
const row = (line: number, p: Partial<ExcelRow> = {}): ExcelRow => ({
  id: `r${line}`, state: 'ok', line, mst: `M${line}`, kenhCode: 'C', noiDung: `ND ${line}`, error: '',
  partner: { id: line, name: `Cty ${line}` }, candidates: [], lookupError: '', closed: true, ...p,
});

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it('lưu dòng lỗi, chưa rõ, chưa gửi và đang gửi, bỏ dòng đã tạo; đang gửi đọc lại thành chưa rõ', () => {
  saveLastBatch('u1', 'b1', [
    row(2),
    row(3, { state: 'wait' }),
    row(4, { state: 'run' }),
    row(5, { state: 'unknown', error: TS24_CREATE_UNSURE_MSG }),
    row(6, { state: 'err', error: 'TS24 từ chối', partner: null }),
  ]);
  const got = loadLastBatch('u1')!;
  expect(got.at).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
  expect(got.rows).toEqual([
    { line: 3, mst: 'M3', khach: 'Cty 3', noiDung: 'ND 3', state: 'wait', text: 'Chưa gửi', stamp: expect.any(String), send: { kenhCode: 'C', partner: { id: 3, name: 'Cty 3' } } },
    { line: 4, mst: 'M4', khach: 'Cty 4', noiDung: 'ND 4', state: 'unknown', text: TS24_CREATE_UNSURE_MSG },
    { line: 5, mst: 'M5', khach: 'Cty 5', noiDung: 'ND 5', state: 'unknown', text: TS24_CREATE_UNSURE_MSG },
    { line: 6, mst: 'M6', khach: '', noiDung: 'ND 6', state: 'err', text: 'TS24 từ chối' },
  ]);
  expect(loadLastBatch('u2')).toBeNull();
});

it('các dòng đã gửi đều xong mà còn dòng chưa gửi: vẫn nhớ', () => {
  saveLastBatch('u1', 'b1', [row(2), row(3, { state: 'wait' })]);
  expect(loadLastBatch('u1')!.rows.map((r) => [r.line, r.state])).toEqual([[3, 'wait']]);
});

it('không còn dòng cần xem thì xóa khóa', () => {
  saveLastBatch('u1', 'b1', [row(2, { state: 'run' })]);
  saveLastBatch('u1', 'b1', [row(2)]);
  expect(localStorage.getItem(KEY)).toBeNull();
  saveLastBatch('u1', 'b1', [row(2, { state: 'run' })]);
  clearLastBatch('u1');
  expect(loadLastBatch('u1')).toBeNull();
});

it.each(['{hỏng', 'null', '[]', '{"b":null}', '{"b":{"at":"x","rows":[]}}', '{"b":{"at":"2026-12-22T02:41:00Z","rows":5}}', '{"b":{"at":"2026-12-22T02:41:00Z","rows":[null]}}'])('dữ liệu hỏng %s → null', (raw) => {
  localStorage.setItem(KEY, raw);
  expect(loadLastBatch('u1')).toBeNull();
});

it('localStorage đầy hoặc bị chặn: không ném', () => {
  const boom = () => {
    throw new DOMException('full', 'QuotaExceededError');
  };
  for (const m of ['setItem', 'getItem', 'removeItem'] as const) vi.spyOn(Storage.prototype, m).mockImplementation(boom);
  expect(() => saveLastBatch('u1', 'b1', [row(2, { state: 'err' })])).not.toThrow();
  expect(() => clearLastBatch('u1')).not.toThrow();
  expect(loadLastBatch('u1')).toBeNull();
});

it('hai tab chạy cùng lúc: mỗi lô một mục, lô sạch không xóa dòng của lô kia', () => {
  saveLastBatch('u1', 'a', [row(2, { state: 'run' })]);
  saveLastBatch('u1', 'b', [row(9, { state: 'err', error: 'TS24 từ chối' })]);
  expect(loadLastBatch('u1')!.rows.map((r) => r.line)).toEqual([2, 9]);
  saveLastBatch('u1', 'b', [row(9)]);
  expect(loadLastBatch('u1')!.rows.map((r) => r.line)).toEqual([2]);
});

it('dữ liệu cũ hỏng vẫn ghi được lô mới', () => {
  localStorage.setItem(KEY, '{hỏng');
  saveLastBatch('u1', 'a', [row(2, { state: 'err', error: 'x' })]);
  expect(loadLastBatch('u1')!.rows).toHaveLength(1);
});

it('nhận dòng chưa gửi đúng một lần, giữ dòng chưa rõ và lỗi', () => {
  saveLastBatch('u1', 'a', [row(2, { state: 'unknown' }), row(3, { state: 'wait' }), row(4, { state: 'wait' })]);
  const waiting = loadLastBatch('u1')!.rows.filter((r) => r.state === 'wait');
  expect(claimWaiting('u1', waiting)).toBe(true);
  expect(loadLastBatch('u1')!.rows.map((r) => r.line)).toEqual([2]);
  expect(claimWaiting('u1', waiting)).toBe(false); // tab thứ hai nạp cùng danh sách
});

it('tab khác nhận rồi ghi lại đúng các dòng đó: danh sách cũ không nhận được nữa', () => {
  saveLastBatch('u1', 'a', [row(3, { state: 'wait' })]);
  const waiting = loadLastBatch('u1')!.rows;
  expect(claimWaiting('u1', waiting)).toBe(true);
  saveLastBatch('u1', 'b', [row(3, { state: 'wait' })]);
  expect(claimWaiting('u1', waiting)).toBe(false);
  expect(loadLastBatch('u1')!.rows.map((r) => r.line)).toEqual([3]);
});

it('lô ghi thêm nhưng chưa ai nhận dòng chờ: danh sách đọc giữa lô vẫn nhận được', () => {
  saveLastBatch('u1', 'a', [row(3, { state: 'run' }), row(4, { state: 'wait' })]);
  const waiting = loadLastBatch('u1')!.rows.filter((r) => r.state === 'wait');
  saveLastBatch('u1', 'a', [row(3), row(4, { state: 'wait' })]);
  expect(claimWaiting('u1', waiting)).toBe(true);
});

it('danh sách đã đổi ở tab khác thì không nhận', () => {
  saveLastBatch('u1', 'a', [row(3, { state: 'wait' }), row(4, { state: 'wait' })]);
  const waiting = loadLastBatch('u1')!.rows;
  saveLastBatch('u1', 'a', [row(3), row(4, { state: 'wait' })]);
  expect(claimWaiting('u1', waiting)).toBe(false);
  expect(loadLastBatch('u1')!.rows.map((r) => r.line)).toEqual([4]);
});

it('đổi khách rồi đổi lại sau khi nạp: vẫn còn cảnh báo trùng với dòng đã tạo', () => {
  const other = { id: 99, name: 'Khách khác' };
  saveLastBatch('u1', 'b1', [row(2), row(3, { state: 'wait', partner: other, dup: 2 })]);
  expect(loadLastBatch('u1')!.rows[0]!.send).toMatchObject({ partner: other, dup: 2 });
});

it('dòng trùng nhớ khách của dòng gốc đã gửi: nạp lại mà khác khách thì không báo, cùng khách thì báo', () => {
  const same = { mst: 'M2', noiDung: 'ND 2' };
  const x = { id: 2, name: 'Cty 2' };
  const y = { id: 99, name: 'Khách khác' };
  // Dòng 2 và 3 đã gửi (khách x, y); dòng 4 chưa gửi.
  const restored = (partner: typeof x) => {
    saveLastBatch('u1', 'b1', [row(2), row(3, { ...same, state: 'unknown', partner: y, dup: 2 }), row(4, { ...same, state: 'wait', partner, dup: 2 })]);
    const send = loadLastBatch('u1')!.rows.find((l) => l.state === 'wait')!.send!;
    return row(4, { ...same, state: 'wait', ...send, candidates: [] });
  };
  const dup = (r: ExcelRow) => excelDups([r])[0]!.dup;
  expect(dup(restored(x))).toBe(2);
  expect(dup(restored(y))).toBe(3);
  const other = restored({ id: 5, name: 'Khách thứ ba' });
  expect(dup(other)).toBeUndefined();
  expect(dup({ ...other, partner: x })).toBe(2); // đổi lại khách đã tạo thì báo lại
  // Dừng thêm lần nữa: vẫn nhớ khách của các dòng đã gửi ở lô đầu.
  clearLastBatch('u1');
  saveLastBatch('u1', 'b2', [other]);
  const again = row(4, { ...same, state: 'wait', ...loadLastBatch('u1')!.rows[0]!.send!, candidates: [] });
  expect([dup(again), dup({ ...again, partner: x }), dup({ ...again, partner: y })]).toEqual([undefined, 2, 3]);
});
