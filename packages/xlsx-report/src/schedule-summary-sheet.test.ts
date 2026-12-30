import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { scheduleSummarySheetXml } from './schedule-summary-sheet';
import { workbookData } from './schedule-test-data';

const files = unzipSync(
  readFileSync(new URL('../../../templates/lich-lam-viec.xlsx', import.meta.url)),
);
const tpl = strFromU8(files['xl/worksheets/sheet2.xml']!);
const cellOf = (xml: string, ref: string): string =>
  new RegExp(`<c r="${ref}"[^>]*?(?:/>|>[^]*?</c>)`).exec(xml)?.[0] ?? '';

const dec = workbookData('2026-12', null);
const jan = workbookData('2027-01', dec.plan);
const decXml = scheduleSummarySheetXml(tpl, dec, 'Lịch T12.2026');
const janXml = scheduleSummarySheetXml(tpl, jan, 'Lịch T1.2027');

describe('sheet đối chiếu', () => {
  it('tuần 1 tháng 12 liệt kê đúng 2 Quản lý trực T7', () => {
    const on = dec.plan.people
      .filter((p) => p.role !== 'staff' && p.weeks[0]!.sat)
      .map((p) => p.name);
    expect(on).toHaveLength(2);
    expect(cellOf(decXml, 'B5')).toContain(on.join(', '));
    expect(cellOf(decXml, 'D5')).toContain(
      `<f>COUNTIF('Lịch T12.2026'!I5:I25,"Làm việc")&amp;" người"</f>`,
    );
    expect(cellOf(decXml, 'E5')).toContain(`<f>COUNTIF('Lịch T12.2026'!E5:E25,"OFF CHIỀU")</f>`);
  });

  it('ô xử lý cao điểm tuần 4 có nhãn cao điểm', () => {
    expect(cellOf(decXml, 'I8')).toContain('Cao điểm iBHXH/iXHD');
    // Mặc định OFF chiều T6: tuần cao điểm mọi người trực T7 đều bị dời, tuần 1 không ai dời.
    const onDuty = dec.plan.people.filter((p) => p.weeks[3]!.sat).length;
    expect(cellOf(decXml, 'I8')).toContain(`đổi ngày OFF chiều: ${onDuty} người`);
    expect(cellOf(decXml, 'I5')).not.toContain('đổi ngày');
  });

  it('khối 2: mỗi người một dòng, số là công thức tham chiếu sheet 1', () => {
    // khối 1: dòng 5–8, khối 2 tiêu đề dòng 11, header 12, người từ 13
    expect(cellOf(decXml, 'D13')).toContain('Trưởng Phòng');
    expect(cellOf(decXml, 'F13')).toContain(`<f>'Lịch T12.2026'!Y5</f>`);
    expect(cellOf(decXml, 'G13')).toContain('<f>4-F13</f>');
    expect(cellOf(decXml, 'I13')).toContain('<f>IF(F13=H13,"OK (40h/tuần)","Lệch")</f>');
    expect(cellOf(decXml, 'E12')).toContain('T7 tháng trước');
  });

  it('tháng có tháng trước: cột T7 tháng trước có giá trị', () => {
    expect(cellOf(janXml, 'E13')).toContain('T7 T12 (26/12)');
    const head = dec.plan.people[0]!;
    expect(cellOf(janXml, 'E14')).toContain(head.weeks.at(-1)!.sat ? 'Làm việc' : 'OFF');
    expect(cellOf(janXml, 'G14')).toContain('<f>5-F14</f>');
  });

  it('khối 3 có 5 dòng tuần tháng 1 và biểu đồ trỏ đúng dòng', () => {
    // khối 1: 5–9; khối 2: tiêu đề 12, header 13, người 14–34; khối 3: tiêu đề 37, header 38, tuần 39–43
    expect(cellOf(janXml, 'A43')).toContain('Tuần 5');
    expect(cellOf(janXml, 'B43')).toContain(`COUNTIF('Lịch T1.2027'!Y5:Y25,"OFF CHIỀU")`);
  });
});
