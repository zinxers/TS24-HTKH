import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { REPORT_FIELDS, type ReportType } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { MR_TREND, QR_PER_PERSON_ROW, REPORT_LAYOUT, WR_ROWS, YR_ROWS } from './layout';

const TYPES: ReportType[] = ['WR', 'MR', 'QR', 'YR'];

describe.each(TYPES)('mẫu %s', (type) => {
  const file = new URL(`../../../templates/report-${type}.xlsx`, import.meta.url);
  const sheet = strFromU8(unzipSync(readFileSync(file))['xl/worksheets/sheet1.xml']!);
  const layout = REPORT_LAYOUT[type];

  it('có mọi ô của layout trong sheet1.xml', () => {
    const refs = ['A6', 'B5', layout.signer];
    if (layout.total) refs.push(layout.total);
    for (const f of Object.values(layout.summary)) refs.push(f.cell);
    for (const f of Object.values(layout.team)) {
      if (f.stacked) for (let i = 0; i < 3; i++) refs.push(`C${f.row + i}`);
      else for (const c of layout.teamCols) refs.push(`${c}${f.row}`);
    }
    if (type === 'WR') for (const row of Object.values(WR_ROWS)) for (const c of layout.teamCols) refs.push(`${c}${row}`);
    if (type === 'YR') for (const row of Object.values(YR_ROWS)) for (const c of layout.teamCols) refs.push(`${c}${row}`);
    if (type === 'QR') for (const c of layout.teamCols) refs.push(`${c}${QR_PER_PERSON_ROW}`);
    if (type === 'MR') refs.push(MR_TREND.total, MR_TREND.arrow, ...MR_TREND.clear);
    const missing = refs.filter((r) => !sheet.includes(`<c r="${r}"`));
    expect(missing).toEqual([]);
  });

  it('key của REPORT_FIELDS và layout khớp nhau', () => {
    const summary = REPORT_FIELDS[type].summary.map((f) => f.key).sort();
    const team = REPORT_FIELDS[type].team.map((f) => f.key).sort();
    expect(Object.keys(layout.summary).sort()).toEqual(summary);
    expect(Object.keys(layout.team).sort()).toEqual(team);
  });
});

describe('mẫu lich-lam-viec', () => {
  const files = unzipSync(readFileSync(new URL('../../../templates/lich-lam-viec.xlsx', import.meta.url)));

  it('có 2 sheet, không calcChain, không sharedStrings, sheet trống để code dựng', () => {
    const wb = strFromU8(files['xl/workbook.xml']!);
    expect(wb).toContain('<sheet name="Lịch T12.2026"');
    expect(wb).toContain('<sheet name="Đối chiếu Team &amp; Xoay tua"');
    expect(files['xl/calcChain.xml']).toBeUndefined();
    expect(files['xl/sharedStrings.xml']).toBeUndefined();
    expect(strFromU8(files['xl/_rels/workbook.xml.rels']!)).not.toMatch(/calcChain|sharedStrings/);
    for (const n of [1, 2]) expect(strFromU8(files[`xl/worksheets/sheet${n}.xml`]!)).toContain('<sheetData/>');
  });
});

describe('mẫu ke-hoach-nam', () => {
  const files = unzipSync(readFileSync(new URL('../../../templates/ke-hoach-nam.xlsx', import.meta.url)));

  it('1 sheet, không sharedStrings, không calcChain, không absPath, sheet trống để code dựng', () => {
    const wb = strFromU8(files['xl/workbook.xml']!);
    expect(wb).toContain('<sheet name="Kế hoạch Lịch làm việc 2027"');
    expect(wb).not.toContain('absPath');
    expect(files['xl/sharedStrings.xml']).toBeUndefined();
    expect(files['xl/calcChain.xml']).toBeUndefined();
    expect(strFromU8(files['xl/_rels/workbook.xml.rels']!)).not.toContain('sharedStrings');
    expect(strFromU8(files['[Content_Types].xml']!)).not.toContain('sharedStrings');
    const sheet = strFromU8(files['xl/worksheets/sheet1.xml']!);
    expect(sheet).toContain('<sheetData/>');
    expect(sheet).toContain('<col min="3" max="5" width="34" customWidth="1"/>');
    expect(strFromU8(files['xl/styles.xml']!)).toMatch(/<cellXfs count="14"/);
  });
});

describe('mẫu report-YR', () => {
  const files = unzipSync(readFileSync(new URL('../../../templates/report-YR.xlsx', import.meta.url)));
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml']!);
  const cell = (ref: string) => new RegExp(`<c r="${ref}"[^>]*?(?:/>|>([\\s\\S]*?)</c>)`).exec(sheet);
  const text = (ref: string) => (cell(ref)?.[1] ?? '').replace(/<[^>]+>/g, '');
  const TEAMS = ['Thuế, Kế toán và Hệ thống quản lý', 'Bảo hiểm xã hội và Quản lý nhân sự', 'Hóa đơn điện tử, Hải quan và Chuyển đổi số'];

  it('chỉ còn sheet báo cáo, không dữ liệu cũ kèm theo', () => {
    const wb = strFromU8(files['xl/workbook.xml']!);
    expect(wb.match(/<sheet /g)).toHaveLength(1);
    expect(wb).toContain('<sheet name="BM-ANH-10.1"');
    expect(wb).not.toContain('absPath');
    expect(Object.keys(files).filter((n) => /sharedStrings|calcChain|charts\/|sheet[2-5]|drawing[2-5]/.test(n))).toEqual([]);
    for (const n of ['[Content_Types].xml', 'xl/_rels/workbook.xml.rels'])
      expect(strFromU8(files[n]!)).not.toMatch(/sharedStrings|calcChain|charts\/|sheet[2-5]|drawing[2-5]/);
    expect(files['xl/media/image1.png']).toBeDefined();
  });

  it('tên team hiện hành, tiêu đề IV, ngày ban hành đúng', () => {
    for (const row of [11, 25]) expect(['C', 'D', 'E'].map((c) => text(`${c}${row}`))).toEqual(TEAMS);
    for (const row of [33, 39]) expect([0, 1, 2].map((i) => text(`A${row + i}`))).toEqual(TEAMS);
    expect(text('A37')).toBe('IV. Kế hoạch năm tới');
    expect(text('E1')).toBe('797/2024/QTBC-TS24');
    expect(text('E3')).toBe('19.12.2024');
  });

  it('ô số liệu và chữ còn trong mẫu nhưng trống', () => {
    const refs = [12, 13, 14, 15, 16, 17, 18, 19, 20, 26, 27, 28].flatMap((r) => ['C', 'D', 'E'].map((c) => `${c}${r}`));
    refs.push('C33', 'C34', 'C35', 'C39', 'C40', 'C41');
    expect(refs.filter((r) => !cell(r))).toEqual([]);
    expect(refs.filter((r) => text(r) !== '')).toEqual([]);
  });
});

describe('mẫu danh-gia-nhan-vien', () => {
  const files = unzipSync(readFileSync(new URL('../../../templates/danh-gia-nhan-vien.xlsx', import.meta.url)));
  const read = (p: string) => strFromU8(files[p]!);

  it('hai sheet; sheet 1 trống để code dựng, sheet 2 giữ hướng dẫn dạng inlineStr', () => {
    const wb = read('xl/workbook.xml');
    expect(wb).toContain('<sheet name="Bảng Đánh Giá P. HTKH"');
    expect(wb).toContain('<sheet name="Hướng Dẫn Đánh Giá"');
    expect(read('xl/worksheets/sheet1.xml')).toContain('<sheetData/>');
    const guide = read('xl/worksheets/sheet2.xml');
    expect(guide).not.toContain('t="s"');
    expect(guide).toContain('QUY CHUẨN VÀ HƯỚNG DẪN ĐÁNH GIÁ');
  });

  it('không còn chỗ chứa dữ liệu người thật hay thông tin máy', () => {
    expect(Object.keys(files).filter((f) => /sharedStrings|calcChain|metadata/.test(f))).toEqual([]);
    for (const p of ['[Content_Types].xml', 'xl/_rels/workbook.xml.rels', 'xl/workbook.xml'])
      expect(read(p)).not.toMatch(/sharedStrings|calcChain|"[^"]*metadata"|absPath|GoogleSheets/);
    expect(read('docProps/core.xml')).not.toMatch(/<dc:creator>[^<]|<cp:lastModifiedBy>[^<]/);
  });
});
