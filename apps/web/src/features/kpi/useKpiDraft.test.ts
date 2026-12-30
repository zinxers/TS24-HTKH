import { act, renderHook } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { appendDraftRows, useKpiDraft } from './useKpiDraft';

const KEY = 'ts24-htkh:kpi-draft:u1';

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('useKpiDraft', () => {
  it('dòng được thêm khi màn đang mở lên (chưa kịp nghe) không bị mất', () => {
    const { result } = renderHook(() => {
      useLayoutEffect(() => void appendDraftRows('u1', [{ ticket: 'HT/9' }]), []);
      return useKpiDraft('u1');
    });
    expect(result.current.rows).toMatchObject([{ ticket: 'HT/9' }]);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject([{ ticket: 'HT/9' }]);
  });

  it('addRow thêm dòng trống với rowId UUID', () => {
    const { result } = renderHook(() => useKpiDraft('u1'));
    act(() => void result.current.addRow());
    expect(result.current.rows).toHaveLength(1);
    expect(result.current.rows[0]!.rowId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it('addRows nối dòng có nội dung với rowId mới', () => {
    const { result } = renderHook(() => useKpiDraft('u1'));
    act(() => void result.current.addRow());
    act(() =>
      result.current.addRows([
        { ticket: 'HT/1', kenh: 'Chat Nhận thông tin', phanLoai: 'Hỗ trợ sử dụng', noiDung: 'In HĐ' },
        { ticket: 'HT/1', kenh: 'Chat Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng', noiDung: 'In HĐ' },
      ]),
    );
    const rows = result.current.rows;
    expect(rows).toHaveLength(3);
    expect(rows[1]).toMatchObject({ ticket: 'HT/1', kenh: 'Chat Nhận thông tin', errors: {} });
    expect(rows[2]!.kenh).toBe('Chat Hoàn Thành');
    expect(new Set(rows.map((r) => r.rowId)).size).toBe(3);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toHaveLength(3);
  });

  it('addRows lưu ngay vào máy, kể cả sau khi unmount', () => {
    const first = renderHook(() => useKpiDraft('u1'));
    const { addRows } = first.result.current;
    first.unmount();
    addRows([{ ticket: 'HT/5', kenh: 'Chat Hoàn Thành', phanLoai: '', noiDung: 'x' }]);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject([{ ticket: 'HT/5', kenh: 'Chat Hoàn Thành' }]);
    const { result } = renderHook(() => useKpiDraft('u1'));
    expect(result.current.rows).toMatchObject([{ ticket: 'HT/5', noiDung: 'x' }]);
  });

  it('mount lại giữ nháp theo từng người dùng', () => {
    const first = renderHook(() => useKpiDraft('u1'));
    act(() => void first.result.current.addRow());
    const id = first.result.current.rows[0]!.rowId;
    act(() => first.result.current.updateRow(id, { ticket: 'TICKET/1' }));
    first.unmount();
    expect(localStorage.getItem(KEY)).toContain('TICKET/1');
    const again = renderHook(() => useKpiDraft('u1'));
    expect(again.result.current.rows[0]).toMatchObject({ rowId: id, ticket: 'TICKET/1', errors: {} });
    expect(renderHook(() => useKpiDraft('u2')).result.current.rows).toEqual([]);
  });

  it('applyResults bỏ dòng ok, giữ dòng error kèm lỗi theo field; sửa field thì xóa lỗi field đó', () => {
    const { result } = renderHook(() => useKpiDraft('u1'));
    act(() => {
      result.current.addRow();
      result.current.addRow();
    });
    const [a, b] = result.current.rows.map((r) => r.rowId) as [string, string];
    act(() =>
      result.current.applyResults([
        { rowId: a, status: 'ok' },
        { rowId: b, status: 'error', errors: [{ field: 'ticket', message: 'Ticket phải có dạng TICKET/số' }] },
      ]),
    );
    expect(result.current.rows).toHaveLength(1);
    expect(result.current.rows[0]).toMatchObject({ rowId: b, errors: { ticket: 'Ticket phải có dạng TICKET/số' } });
    act(() => result.current.updateRow(b, { ticket: 'TICKET/2' }));
    expect(result.current.rows[0]!.errors).toEqual({});
    act(() => result.current.removeRow(b));
    expect(result.current.rows).toEqual([]);
  });

  it('localStorage ném lỗi: vẫn chạy với nháp rỗng', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useKpiDraft('u1'));
    expect(result.current.rows).toEqual([]);
    act(() => void result.current.addRow());
    expect(result.current.rows).toHaveLength(1);
  });

  it('dòng nháp cũ thiếu field: mặc định chuỗi rỗng', () => {
    localStorage.setItem(KEY, JSON.stringify([{ rowId: 'abc-12345' }]));
    expect(renderHook(() => useKpiDraft('u1')).result.current.rows[0]).toEqual({
      rowId: 'abc-12345', ticket: '', kenh: '', phanLoai: '', noiDung: '', errors: {},
    });
  });

  it('dữ liệu hỏng trong localStorage: bắt đầu rỗng', () => {
    localStorage.setItem(KEY, '{không phải json');
    expect(renderHook(() => useKpiDraft('u1')).result.current.rows).toEqual([]);
  });

  it('sự kiện storage cùng key nạp lại nháp, key khác bị bỏ qua', () => {
    const { result } = renderHook(() => useKpiDraft('u1'));
    const row = { rowId: 'abcdefgh-1', ticket: 'TICKET/9', kenh: '', phanLoai: '', noiDung: '' };
    act(() => {
      localStorage.setItem(KEY, JSON.stringify([row]));
      window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    });
    expect(result.current.rows).toMatchObject([{ rowId: 'abcdefgh-1', ticket: 'TICKET/9' }]);
    act(() => {
      localStorage.setItem('khac', '[]');
      window.dispatchEvent(new StorageEvent('storage', { key: 'khac' }));
    });
    expect(result.current.rows).toHaveLength(1);
  });

  it('replaceRows thay toàn bộ nháp và lưu localStorage', () => {
    const { result } = renderHook(() => useKpiDraft('u1'));
    act(() => result.current.addRows([{ ticket: 'CU/1' }]));
    act(() => result.current.replaceRows([{ ticket: 'MOI/1' }, { ticket: 'MOI/2' }]));
    expect(result.current.rows.map((r) => r.ticket)).toEqual(['MOI/1', 'MOI/2']);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject([{ ticket: 'MOI/1' }, { ticket: 'MOI/2' }]);
  });

  it('bỏ dòng nháp có rowId sai dạng', () => {
    const good = { rowId: 'abcdefgh-1', ticket: '' };
    localStorage.setItem(KEY, JSON.stringify([good, { rowId: 'short' }, { rowId: 'có dấu!!!!!!' }]));
    const { result } = renderHook(() => useKpiDraft('u1'));
    expect(result.current.rows.map((r) => r.rowId)).toEqual(['abcdefgh-1']);
  });

  it('appendDraftRows vẫn thêm khi nháp đã 1000 dòng', () => {
    const seed = Array.from({ length: 1000 }, (_, i) => ({ rowId: `row-${String(i).padStart(8, '0')}`, ticket: '', kenh: '', phanLoai: '', noiDung: '' }));
    localStorage.setItem(KEY, JSON.stringify(seed));
    appendDraftRows('u1', [{ ticket: 'HT/9' }]);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toHaveLength(1001);
  });

  it('nháp ghi từ lô chạy sau khi rời trang: màn KPI cùng tab nhận ngay, sửa ô không làm mất', () => {
    const batch = renderHook(() => useKpiDraft('u1'));
    const { addRows } = batch.result.current;
    batch.unmount();
    const { result } = renderHook(() => useKpiDraft('u1'));
    act(() => void result.current.addRow());
    act(() => void addRows([{ ticket: 'TICKET/1', noiDung: 'x' }]));
    expect(result.current.rows.map((r) => r.ticket)).toEqual(['', 'TICKET/1']);
    act(() => result.current.updateRow(result.current.rows[0]!.rowId, { ticket: 'TICKET/2' }));
    expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject([{ ticket: 'TICKET/2' }, { ticket: 'TICKET/1' }]);
  });

  it('nháp thêm cho người dùng khác: bỏ qua', () => {
    const { result } = renderHook(() => useKpiDraft('u1'));
    act(() => void appendDraftRows('u2', [{ ticket: 'TICKET/1' }]));
    expect(result.current.rows).toEqual([]);
  });

  it('clearRows xóa hết và lưu máy', () => {
    const { result } = renderHook(() => useKpiDraft('u1'));
    act(() => result.current.addRows([{ ticket: 'CU/1' }]));
    act(() => result.current.clearRows());
    expect(result.current.rows).toEqual([]);
    expect(localStorage.getItem(KEY)).toBe('[]');
  });
});

it('addRow trả rowId mới; duplicateRow chèn ngay dưới, giữ mọi ô trừ Ticket', () => {
  localStorage.clear();
  const { result } = renderHook(() => useKpiDraft('u1'));
  let a = '';
  act(() => {
    a = result.current.addRow();
    result.current.addRow();
  });
  expect(result.current.rows[0]!.rowId).toBe(a);
  act(() => result.current.updateRow(a, { ticket: 'TICKET/1', kenh: 'Email Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng', noiDung: 'X' }));
  let copy = '';
  act(() => {
    copy = result.current.duplicateRow(a);
  });
  expect(result.current.rows).toHaveLength(3);
  expect(result.current.rows[1]).toEqual({ rowId: copy, ticket: '', kenh: 'Email Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng', noiDung: 'X', errors: {} });
  expect(copy).not.toBe(a);
});
