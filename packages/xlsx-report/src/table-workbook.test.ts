import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readFirstSheet } from './read-sheet';
import { buildTableWorkbook } from './table-workbook';

describe('buildTableWorkbook', () => {
  it('đọc lại bằng readFirstSheet', () => {
    const bytes = buildTableWorkbook([{ name: 'A', header: ['x', 'y'], rows: [['a', 1], ['b', 2.5]] }]);
    expect(readFirstSheet(bytes)).toEqual([['x', 'y'], ['a', '1'], ['b', '2.5']]);
  });

  it('nhiều sheet', () => {
    const bytes = buildTableWorkbook([
      { name: 'Tổng hợp', header: ['x'], rows: [] },
      { name: 'Chi tiết', header: ['y'], rows: [['z']], widths: [20] },
    ]);
    const files = unzipSync(bytes);
    expect(files['xl/worksheets/sheet2.xml']).toBeDefined();
    expect(strFromU8(files['xl/workbook.xml']!)).toContain('name="Chi tiết"');
    expect(strFromU8(files['xl/worksheets/sheet2.xml']!)).toContain('<cols>');
  });

  it('chuỗi giống công thức vẫn là chữ', () => {
    const bytes = buildTableWorkbook([{ name: 'A', header: ['h'], rows: [['=1+1']] }]);
    const xml = strFromU8(unzipSync(bytes)['xl/worksheets/sheet1.xml']!);
    expect(xml).toContain('t="inlineStr"');
    expect(xml).not.toContain('<f>');
    expect(readFirstSheet(bytes)[1]).toEqual(['=1+1']);
  });

  it('giữ nguyên & < > và tiếng Việt', () => {
    const v = 'Tiếng Việt & <b> "x"';
    expect(readFirstSheet(buildTableWorkbook([{ name: 'A', header: [v], rows: [[v]] }]))).toEqual([[v], [v]]);
  });
});
