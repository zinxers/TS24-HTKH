import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { REPORT_FIELDS, type ReportType } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { MR_TREND, QR_PER_PERSON_ROW, REPORT_LAYOUT, WR_ROWS } from './layout';

const TYPES: ReportType[] = ['WR', 'MR', 'QR'];

describe.each(TYPES)('mẫu %s', (type) => {
  const file = new URL(`../../../templates/report-${type}.xlsx`, import.meta.url);
  const sheet = strFromU8(unzipSync(readFileSync(file))['xl/worksheets/sheet1.xml']!);
  const layout = REPORT_LAYOUT[type];

  it('có mọi ô của layout trong sheet1.xml', () => {
    const refs = ['A6', 'B5', layout.signer, layout.total];
    for (const f of Object.values(layout.summary)) refs.push(f.cell);
    for (const f of Object.values(layout.team)) {
      if (f.stacked) for (let i = 0; i < 3; i++) refs.push(`C${f.row + i}`);
      else for (const c of layout.teamCols) refs.push(`${c}${f.row}`);
    }
    if (type === 'WR') for (const row of Object.values(WR_ROWS)) for (const c of layout.teamCols) refs.push(`${c}${row}`);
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
