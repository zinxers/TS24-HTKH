import { readFileSync } from 'node:fs';
import { yearPlanRows } from '@ts24-htkh/shared';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { yearPlanFileName, yearPlanWorkbook } from './year-plan-sheet';

const template = new Uint8Array(readFileSync(new URL('../../../templates/ke-hoach-nam.xlsx', import.meta.url)));
const open = (bytes: Uint8Array) => {
  const f = unzipSync(bytes);
  return { wb: strFromU8(f['xl/workbook.xml']!), app: strFromU8(f['docProps/app.xml']!), sheet: strFromU8(f['xl/worksheets/sheet1.xml']!) };
};
const cell = (xml: string, ref: string) => xml.match(new RegExp(`<c r="${ref}"[^>]*?(?:/>|>.*?</c>)`))?.[0] ?? '';

describe('yearPlanWorkbook', () => {
  it('tên file ASCII theo năm', () => {
    expect(yearPlanFileName(2027)).toBe('Ke-hoach-lich-lam-viec-2027.xlsx');
  });

  it('đổi tên sheet theo năm', () => {
    const { wb, app } = open(yearPlanWorkbook(template, 2028, yearPlanRows(2028, [])));
    expect(wb).toContain('<sheet name="Kế hoạch Lịch làm việc 2028"');
    expect(app).toContain('Kế hoạch Lịch làm việc 2028');
  });

  it('2027: 17 dòng mục II, các khối dời theo số dòng', () => {
    const { sheet } = open(yearPlanWorkbook(template, 2027, yearPlanRows(2027, [])));
    expect(sheet).toContain('<dimension ref="A1:F34"/>');
    expect(sheet).toContain('ĐĂNG KÝ LỊCH LÀM VIỆC NĂM 2027 – P. HTKH');
    expect(sheet).toContain('II. KẾ HOẠCH ĐĂNG KÝ 12 THÁNG NĂM 2027');
    expect(cell(sheet, 'A9')).toContain('s="3"');
    expect(cell(sheet, 'B9')).toContain('s="8"');
    expect(cell(sheet, 'A10')).toContain('s="5"');
    expect(cell(sheet, 'B10')).toContain('s="7"');
    expect(cell(sheet, 'A25')).toContain('>12<');
    expect(cell(sheet, 'A26')).toContain('Lưu ý: Ngày lễ lấy theo');
    expect(cell(sheet, 'A28')).toContain('III. NỘI DUNG TRÌNH PHÊ DUYỆT');
    expect(cell(sheet, 'B31')).toContain('s="9"');
    expect(cell(sheet, 'B31')).toContain('CEO phê duyệt');
    expect(cell(sheet, 'E31')).toContain('s="13"');
    expect(cell(sheet, 'E31')).toContain('Trưởng phòng HTKH');
    expect(sheet).toContain('<mergeCells count="9">');
    for (const m of ['A26:F26', 'A28:F28', 'A29:F29']) expect(sheet).toContain(`<mergeCell ref="${m}"/>`);
  });

  it('1 dòng mục II', () => {
    const { sheet } = open(yearPlanWorkbook(template, 2027, yearPlanRows(2027, []).slice(0, 1)));
    expect(sheet).toContain('<dimension ref="A1:F18"/>');
    expect(cell(sheet, 'B15')).toContain('CEO phê duyệt');
  });
});
