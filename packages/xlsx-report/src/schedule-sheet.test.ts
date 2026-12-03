import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { cellText } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { scheduleFileName, scheduleSheetXml } from './schedule-sheet';
import { scheduleWorkbook } from './schedule-workbook';
import { workbookData } from './schedule-test-data';
import { colName } from './sheet-builder';

const template = readFileSync(new URL('../../../templates/lich-lam-viec.xlsx', import.meta.url));
const tplSheet1 = strFromU8(unzipSync(template)['xl/worksheets/sheet1.xml']!);
const cellOf = (xml: string, ref: string): string =>
  new RegExp(`<c r="${ref}"[^>]*?(?:/>|>[^]*?</c>)`).exec(xml)?.[0] ?? '';
const merges = (xml: string) => [...xml.matchAll(/<mergeCell ref="([^"]+)"/g)].map((m) => m[1]);

const dec = workbookData('2026-12', null);
const jan = workbookData('2027-01', dec.plan);
const decXml = scheduleSheetXml(tplSheet1, dec);
const janXml = scheduleSheetXml(tplSheet1, jan);

describe('sheet lịch tháng 12/2026 (4 tuần)', () => {
  it('merge tiêu đề và khối tuần', () => {
    expect(merges(decXml)).toEqual(
      expect.arrayContaining(['A1:AA1', 'A2:AA2', 'E3:I3', 'J3:N3', 'O3:S3', 'T3:X3', 'A26:D26']),
    );
    expect(decXml).toContain('<dimension ref="A1:AA31"/>');
  });

  it('dòng 5 là Trưởng phòng, cột Team trống', () => {
    expect(cellOf(decXml, 'D5')).toContain('Trưởng Phòng');
    expect(cellOf(decXml, 'B5')).not.toContain('<t');
    expect(cellOf(decXml, 'C5')).toContain('Quản lý (TP)');
  });

  it('công thức Y5 và Z5', () => {
    expect(cellOf(decXml, 'Y5')).toContain(
      '<f>IF(I5="Làm việc",1,0)+IF(N5="Làm việc",1,0)+IF(S5="Làm việc",1,0)+IF(X5="Làm việc",1,0)</f><v>2</v>',
    );
    expect(cellOf(decXml, 'Z5')).toContain('<f>COUNTIF(E5:X5,"OFF CHIỀU")</f><v>2</v>');
  });

  it('dòng quân số có COUNTIF và giá trị đúng', () => {
    const working = dec.plan.people.filter((p) => cellText(p.weeks[0]!, 0) === 'Làm việc').length;
    expect(cellOf(decXml, 'E26')).toContain(`<f>COUNTIF(E5:E25,"Làm việc")</f><v>${working}</v>`);
  });

  it('dòng Quản lý trực cộng đúng các dòng Quản lý', () => {
    const rows = dec.plan.people.flatMap((p, i) => (p.role === 'staff' ? [] : [i + 5]));
    expect(cellOf(decXml, 'I27')).toContain(
      `<f>${rows.map((r) => `IF(I${r}="Làm việc",1,0)`).join('+')}</f><v>2</v>`,
    );
  });

  it('ô dùng đúng style của mẫu theo giá trị', () => {
    const vals: Record<string, string> = { 'Làm việc': '7', 'OFF CHIỀU': '9', OFF: '8' };
    dec.plan.people.forEach((p, i) => {
      const r = i + 5;
      for (let d = 0; d < 5; d++) {
        const col = String.fromCharCode(69 + d); // E..I tuần 1
        const text = cellText(p.weeks[0]!, d as 0 | 1 | 2 | 3 | 4);
        expect(cellOf(decXml, `${col}${r}`)).toContain(` s="${vals[text]}"`);
        expect(cellOf(decXml, `${col}${r}`)).toContain(`>${text}<`);
      }
    });
  });

  it('tiêu đề ngày cao điểm có nhãn và style cao điểm', () => {
    expect(cellOf(decXml, 'W4')).toContain('Cao điểm iBHXH/iXHD');
    expect(cellOf(decXml, 'W4')).toContain(' s="2"');
    expect(cellOf(decXml, 'E4')).toContain(' s="1"');
    expect(cellOf(decXml, 'T3')).toContain('Cao điểm');
  });
});

describe('sheet lịch tháng 01/2027 (5 tuần)', () => {
  it('merge tuần 5 và 3 cột tổng sau 25 ô ngày', () => {
    expect(merges(janXml)).toEqual(
      expect.arrayContaining(['A1:AF1', 'Y3:AC3', 'AD3:AD4', 'AE3:AE4', 'AF3:AF4']),
    );
    expect(cellOf(janXml, 'AD5')).toContain('IF(AC5="Làm việc",1,0)');
    expect(cellOf(janXml, 'AE5')).toContain('COUNTIF(E5:AC5,"OFF CHIỀU")');
    expect(cellOf(janXml, 'AF5')).toContain('40 giờ');
    expect(janXml).toContain('<col min="5" max="29"');
  });
});

describe('scheduleWorkbook', () => {
  it('mở lại được, 2 sheet, tên sheet theo tháng', () => {
    const files = unzipSync(scheduleWorkbook(template, jan));
    const wb = strFromU8(files['xl/workbook.xml']!);
    expect(wb).toContain('<sheet name="Lịch T1.2027"');
    expect(wb).toContain('<sheet name="Đối chiếu Team &amp; Xoay tua"');
    expect(files['xl/worksheets/sheet1.xml']).toBeDefined();
    expect(strFromU8(files['xl/worksheets/sheet2.xml']!)).toContain("'Lịch T1.2027'!");
  });

  it('tên file', () => {
    expect(scheduleFileName('2026-12')).toBe('Lich-lam-viec-T12.2026.xlsx');
    expect(scheduleFileName('2027-01')).toBe('Lich-lam-viec-T1.2027.xlsx');
  });
});

describe('sheet lịch có ngày lễ (04/2027, lễ 30/04 và 01/05)', () => {
  const hol = [
    { day: '2027-04-30' as never, name: 'Giải phóng miền Nam' },
    { day: '2027-05-01' as never, name: 'Quốc tế Lao động' },
  ];
  const apr = workbookData('2027-04', null, hol);
  const xml = scheduleSheetXml(tplSheet1, apr);
  const fri = colName(4 + 5 * 4 + 3);
  const sat = colName(4 + 5 * 4 + 4);

  it('ô T6 của mọi người ghi Nghỉ lễ, ô T7 giữ Làm việc hoặc OFF', () => {
    apr.plan.people.forEach((p, i) => {
      expect(cellOf(xml, `${fri}${5 + i}`)).toContain('>Nghỉ lễ</t>');
      expect(cellOf(xml, `${sat}${5 + i}`)).toContain(
        p.weeks[4]!.sat ? '>Làm việc</t>' : '>OFF</t>',
      );
    });
  });

  it('quân số T6 lễ là 0', () => {
    expect(cellOf(xml, `${fri}26`)).toContain('<v>0</v>');
  });

  it('chú thích thêm dòng Nghỉ lễ', () => {
    expect(cellOf(xml, 'B32')).toContain('>Nghỉ lễ</t>');
    expect(cellOf(xml, 'C32')).toContain('>*Nghỉ lễ theo quy định</t>');
    expect(xml).toContain(`<dimension ref="A1:${colName(6 + 25)}32"/>`);
  });

  it('không có lễ thì sheet y hệt trước', () => {
    expect(scheduleSheetXml(tplSheet1, workbookData('2026-12', null, []))).toBe(decXml);
    expect(decXml).not.toContain('Nghỉ lễ');
  });
});
