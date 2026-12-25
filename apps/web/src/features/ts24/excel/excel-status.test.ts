import { describe, expect, it } from 'vitest';
import { excelCounts, excelDups, excelStatus, excelSummary, type ExcelRow } from './excel-status';

const row = (p: Partial<ExcelRow> = {}): ExcelRow => ({
  id: 'r1', state: 'wait', line: 2, mst: '0101', kenhCode: 'C', noiDung: 'In HĐ', error: '',
  partner: { id: 7, name: 'Cty A' }, candidates: [], lookupError: '', closed: false, ...p,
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
  it('khách chỉ khớp tên → nhắc kiểm tra khách, tone warn; đúng MST thì không', () => {
    const c = (vat: string) => [{ id: 7, name: 'Cty 0101', vat, email: '' }];
    expect(excelStatus(row({ candidates: c('0999') }))).toEqual({ text: 'Chờ, kiểm tra khách', tone: 'warn' });
    expect(excelStatus(row({ candidates: c('0999'), dup: 2 }))).toEqual({ text: 'Chờ, kiểm tra khách — Trùng dòng 2', tone: 'warn' });
    expect(excelStatus(row({ candidates: c('0101') }))).toEqual({ text: 'Chờ', tone: 'wait' });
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

describe('excelSummary', () => {
  it('đã tạo, đã đóng, dòng nháp', () => {
    expect(excelSummary(3, 2, 6, 0)).toBe('Đã tạo 3 ticket, đóng 2, thêm 6 dòng nháp vào Báo cáo.');
  });
  it('còn dòng chờ', () => {
    expect(excelSummary(3, 2, 6, 2)).toBe('Đã tạo 3 ticket, đóng 2, thêm 6 dòng nháp vào Báo cáo. Còn 2 dòng chờ.');
  });
});

it('excelCounts: tách đã đóng, chưa đóng, chưa rõ, lỗi, chờ', () => {
  const rows = [
    row({ state: 'ok', closed: true }), row({ state: 'ok', closed: true }), row({ state: 'ok' }),
    row({ state: 'unknown' }), row({ state: 'err' }), row({ state: 'err' }), row(), row({ state: 'run' }),
  ];
  expect(excelCounts(rows)).toEqual({ ok: 3, closed: 2, open: 1, unknown: 1, err: 2, wait: 1 });
});

describe('excelDups', () => {
  const at = (line: number, id: number, dup?: number) => row({ line, partner: { id, name: `K${id}` }, dup });
  const dups = (rows: ExcelRow[]) => excelDups(rows).map((r) => r.dup);
  it('cùng khách mới là trùng; so với dòng gần đầu nhất cùng khách', () => {
    expect(dups([at(2, 1), at(3, 1, 2), at(4, 5, 2), at(5, 5, 2)])).toEqual([undefined, 2, undefined, 4]);
  });
  it('nạp lại hai lô cùng lúc: dòng cùng số của file khác không phải dòng gốc', () => {
    const other = { ...at(2, 5), mst: '999', noiDung: 'Việc khác' };
    expect(dups([other, at(3, 1, 2)])).toEqual([undefined, 2]);
    expect(dups([{ ...at(3, 1, 2), mst: '999' }, at(2, 1), at(4, 1, 2)])).toEqual([2, undefined, 2]);
  });
  it('nạp lại hai lô của cùng một file: hai dòng cùng số, cùng khách vẫn báo trùng', () => {
    const y = { ...at(3, 5, 2), dupOf: [{ line: 2, partnerId: 1 }] };
    expect(dups([y, { ...y }])).toEqual([undefined, 3]);
    expect(dups([y, at(2, 5)])).toEqual([2, undefined]); // lô kia đứng sau nhưng số dòng nhỏ hơn
  });
  it('dòng gốc không còn trong danh sách (đã tạo ở lô trước): giữ báo trùng', () => {
    expect(dups([at(3, 1, 2), at(4, 5, 2)])).toEqual([2, 2]);
  });
});
