import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearDeviceData, deviceData } from './device-data';

const DRAFT = (id: string) => `ts24-htkh:kpi-draft:${id}`;
const BATCH = (id: string) => `ts24-htkh:ts24-last-batch:${id}`;
const draftRow = (n: number, ticket: string) => ({ rowId: `dong-so-${n}`, ticket, kenh: '', phanLoai: '', noiDung: '' });
const batchRow = (line: number, state: string) => ({ line, mst: `M${line}`, khach: '', noiDung: '', state, text: '' });

function fill(id: string) {
  localStorage.setItem(DRAFT(id), JSON.stringify([draftRow(1, 'HT/1'), draftRow(2, '  ')]));
  localStorage.setItem(
    BATCH(id),
    JSON.stringify({ b1: { at: '2026-12-22T02:41:00Z', rows: [batchRow(2, 'unknown'), batchRow(3, 'wait'), batchRow(4, 'wait')] } }),
  );
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it('đếm nháp có nội dung (bỏ dòng trống), dòng của lô và dòng chưa rõ', () => {
  fill('u1');
  expect(deviceData('u1')).toEqual({ draft: 1, batch: 3, unknown: 1 });
  expect(deviceData('u2')).toEqual({ draft: 0, batch: 0, unknown: 0 });
});

it('ô trong nháp đã lưu không phải chuỗi: vẫn đếm được', () => {
  localStorage.setItem(DRAFT('u1'), JSON.stringify([{ ...draftRow(1, ''), ticket: 5 }]));
  expect(deviceData('u1').draft).toBe(1);
});

it('xóa: chỉ dữ liệu của người đang đăng xuất', () => {
  fill('u1');
  fill('u2');
  localStorage.setItem('ts24-htkh:login-remember', '1');
  clearDeviceData('u1');
  expect(localStorage.getItem(DRAFT('u1'))).toBeNull();
  expect(localStorage.getItem(BATCH('u1'))).toBeNull();
  expect(deviceData('u2')).toEqual({ draft: 1, batch: 3, unknown: 1 });
  expect(localStorage.getItem('ts24-htkh:login-remember')).toBe('1');
});

it('localStorage bị chặn: đếm ra 0, xóa không ném', () => {
  fill('u1');
  for (const m of ['getItem', 'removeItem'] as const)
    vi.spyOn(Storage.prototype, m).mockImplementation(() => {
      throw new DOMException('chặn', 'SecurityError');
    });
  expect(deviceData('u1')).toEqual({ draft: 0, batch: 0, unknown: 0 });
  expect(() => clearDeviceData('u1')).not.toThrow();
});
