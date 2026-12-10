import { describe, expect, it } from 'vitest';
import { excelStatus, excelSummary, type ExcelRow } from './excel-status';

const row = (p: Partial<ExcelRow> = {}): ExcelRow => ({
  id: 'r1', state: 'wait', line: 2, mst: '0101', kenhCode: 'C', noiDung: 'In HĐ', error: '',
  partner: { id: 7, name: 'Cty A' }, lookupError: '', closed: false, ...p,
});
const ok = (name: string, warning = '') => ({ odooId: 1, name, warning, closed: true });

describe('excelStatus (Ts24.html:667-671, 753)', () => {
  it('lỗi dòng → ✗ + lỗi', () => {
    expect(excelStatus(row({ state: 'err', error: 'Thiếu MST', partner: null }))).toEqual({ text: '✗ Thiếu MST', tone: 'err' });
  });
  it('không có khách → ✗ + lookupError', () => {
    const r = row({ state: 'err', partner: null, lookupError: 'Không tìm thấy khách hàng có MST 0101' });
    expect(excelStatus(r)).toEqual({ text: '✗ Không tìm thấy khách hàng có MST 0101', tone: 'err' });
  });
  it('trùng dòng → Chờ — Trùng dòng N, tone warn', () => {
    expect(excelStatus(row({ dup: 2 }))).toEqual({ text: 'Chờ — Trùng dòng 2', tone: 'warn' });
  });
  it('chờ và đang chạy', () => {
    expect(excelStatus(row())).toEqual({ text: 'Chờ', tone: 'wait' });
    expect(excelStatus(row({ state: 'run' }))).toEqual({ text: 'Đang tạo…', tone: 'run' });
  });
  it('ok: tên, đã đóng, cảnh báo', () => {
    expect(excelStatus(row({ state: 'ok', closed: true, result: ok('TICKET/1') }))).toEqual({ text: '✓ TICKET/1 (đã đóng)', tone: 'ok' });
    expect(excelStatus(row({ state: 'ok', closed: true, result: ok('TICKET/1', 'Chưa ghi log') }))).toEqual({
      text: '✓ TICKET/1 (đã đóng) — Chưa ghi log',
      tone: 'warn',
    });
    expect(excelStatus(row({ state: 'ok', result: ok('') }))).toEqual({ text: '✓ Đã tạo', tone: 'ok' });
  });
  it('unknown → ? + lỗi; lỗi khi tạo → ✗ + lỗi', () => {
    expect(excelStatus(row({ state: 'unknown', error: 'Không rõ kết quả' }))).toEqual({ text: '? Không rõ kết quả', tone: 'unknown' });
    expect(excelStatus(row({ state: 'err', error: 'TS24 từ chối' }))).toEqual({ text: '✗ TS24 từ chối', tone: 'err' });
  });
});

describe('excelSummary (Ts24.html:825)', () => {
  it('nguyên văn bản cũ', () => {
    expect(excelSummary(3, 2, 6, 1, 0)).toBe('Đã tạo 3 ticket (đã đóng 2), thêm 6 dòng nháp vào Báo cáo; lỗi 1 dòng.');
  });
  it('còn dòng chờ', () => {
    expect(excelSummary(3, 2, 6, 1, 2)).toBe('Đã tạo 3 ticket (đã đóng 2), thêm 6 dòng nháp vào Báo cáo; lỗi 1 dòng; còn 2 dòng chờ.');
  });
});
