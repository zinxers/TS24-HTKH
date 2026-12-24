import { describe, expect, it } from 'vitest';
import { kpiImportRows } from './kpi-import';
import { normalizeText } from './normalize';
import { checkKpiRow } from './schemas/kpi';
import { ts24EmailSheetRows, ts24SheetRows } from './ts24/sheet';

const MARKS = '\u0301\u0316';

describe('normalizeText', () => {
  it('chữ Việt dựng sẵn và tổ hợp cho cùng kết quả như String.normalize', () => {
    const s = 'Hỗ trợ sử dụng, Đặng Văn Ưỡng';
    expect(normalizeText(s.normalize('NFD'), 'NFC')).toBe(s);
    expect(normalizeText(s, 'NFD')).toBe(s.normalize('NFD'));
  });

  it('giữ tối đa 30 dấu ghép liền nhau, chữ phía sau còn nguyên', () => {
    expect(normalizeText('x' + '\u0316'.repeat(30) + 'y', 'NFC')).toBe('x' + '\u0316'.repeat(30) + 'y');
    expect(normalizeText('x' + '\u0316'.repeat(31) + 'y', 'NFC')).toBe('x' + '\u0316'.repeat(30) + 'y');
  });
});

// Ngưỡng rộng cho CI: chuẩn hóa tuyến tính chỉ mất vài chục ms.
describe('chuỗi dấu ghép dài không làm treo', () => {
  const long = 'x' + MARKS.repeat(16_000);
  const rows = Array.from({ length: 5 }, () => [long, long, long, long]);
  it.each([
    ['nhập KPI', () => kpiImportRows(rows)],
    ['nhập Ticket', () => ts24SheetRows([[], ...rows])],
    ['nhập Email', () => ts24EmailSheetRows([[], ...rows])],
    ['gửi KPI', () => checkKpiRow({ rowId: 'row-0001', ticket: long, kenh: long, phanLoai: long, noiDung: long })],
  ])('%s', (_name, run) => {
    const start = performance.now();
    run();
    expect(performance.now() - start).toBeLessThan(500);
  });
});
