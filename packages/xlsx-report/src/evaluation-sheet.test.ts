import { readFileSync } from 'node:fs';
import { type ApprovedEvaluation, type ApprovedRow, EMPTY_SCORES, SCORE_KEYS, type Scores } from '@ts24-htkh/shared';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { evaluationFileName, evaluationWorkbook } from './evaluation-sheet';

const template = new Uint8Array(readFileSync(new URL('../../../templates/danh-gia-nhan-vien.xlsx', import.meta.url)));
const S = (v: number[]): Scores => Object.fromEntries(SCORE_KEYS.map((k, i) => [k, v[i]!])) as Scores;
const row = (fullName: string, patch: Partial<ApprovedRow> = {}): ApprovedRow => ({
  userId: fullName,
  employeeCode: null,
  fullName,
  role: 'staff',
  scores: S([16, 16, 14, 8, 8, 9, 8, 5]),
  surplus: false,
  excluded: false,
  work: '',
  ...patch,
});

const data = (): ApprovedEvaluation => ({
  month: '2026-12',
  head: row('Người Trưởng', { role: 'head', employeeCode: '0001', scores: EMPTY_SCORES, work: 'Điều hành' }),
  teams: [
    {
      id: 't1',
      name: 'Team Một',
      rows: [
        row('Người Một', { role: 'manager', employeeCode: '0417', work: '=1+1 <b> &' }),
        row('Người Hai', { surplus: true }),
        row('Người Nghỉ', { excluded: true, scores: EMPTY_SCORES }),
      ],
    },
    { id: 't2', name: 'Team Hai', rows: [row('Người Ba', { scores: S([20, 20, 15, 10, 10, 10, 10, 5]) })] },
    { id: 't3', name: 'Team Ba', rows: [row('Người Bốn', { scores: S([10, 10, 10, 5, 5, 5, 5, 2.5]) })] },
  ],
});

const sheet = (d: ApprovedEvaluation) => strFromU8(unzipSync(evaluationWorkbook(template, d))['xl/worksheets/sheet1.xml']!);
const cell = (xml: string, ref: string) => xml.match(new RegExp(`<c r="${ref}"[^>]*?(?:/>|>.*?</c>)`, 's'))?.[0] ?? '';
const value = (xml: string, ref: string) => Number(/<v>(.*?)<\/v>/.exec(cell(xml, ref))?.[1]);

describe('evaluationWorkbook', () => {
  const x = sheet(data());

  it('tên file theo tháng', () => {
    expect(evaluationFileName('2026-12')).toBe('HTKH - Bảng đánh giá NV Tháng 12 2026.xlsx');
  });

  it('tiêu đề, tên team, Mã NV dạng chữ', () => {
    expect(cell(x, 'A2')).toContain('Tháng đánh giá: 12/2026 | Bộ phận: Hỗ trợ Khách hàng');
    expect(cell(x, 'E6')).toContain('NHÓM 1 (Team Một)');
    expect(cell(x, 'E9')).toContain('NHÓM 2 (Team Hai)');
    expect(cell(x, 'B7')).toContain('>0417<');
    expect(cell(x, 'B7')).toContain('inlineStr');
    expect(cell(x, 'B8')).toBe('<c r="B8" s="30"/>');
    expect([cell(x, 'D5'), cell(x, 'D7'), cell(x, 'D8')].map((c) => />([^<>]+)<\/t>/.exec(c)?.[1])).toEqual([
      'Trưởng phòng',
      'Phó Trưởng phòng',
      'Nhân viên',
    ]);
    expect(['A5', 'A7', 'A8', 'A10', 'A12'].map((r) => value(x, r))).toEqual([1, 2, 3, 4, 5]);
  });

  it('công thức ở mọi dòng người, kèm giá trị; Loại C ghi chữ', () => {
    expect(cell(x, 'G8')).toContain('<f>E8+F8</f>');
    expect(cell(x, 'K8')).toContain('<f>H8+I8+J8</f>');
    expect(cell(x, 'O8')).toContain('<f>L8+M8+N8</f>');
    expect(cell(x, 'P7')).toContain('<f>G7+K7+O7</f>');
    expect(value(x, 'P7')).toBe(84);
    expect(cell(x, 'Q7')).toContain('<f>IF(P7&gt;=85, "Loại A", IF(P7&gt;=70, "Loại B", "Loại D"))</f><v>Loại B</v>');
    expect(cell(x, 'Q8')).toMatch(/inlineStr.*Loại C/);
    expect(cell(x, 'Q8')).not.toContain('<f>');
  });

  it('dòng trung bình và dòng Trưởng phòng trỏ tới nó', () => {
    expect(cell(x, 'A13')).toContain('TRUNG BÌNH PHÒNG');
    expect(cell(x, 'E13')).toContain('<f>AVERAGE(E7:E12)</f>');
    expect(value(x, 'E13')).toBe(15.5);
    expect(cell(x, 'E5')).toContain('<f>E13</f>');
    expect(value(x, 'P5')).toBe(value(x, 'P13'));
    expect(value(x, 'P13')).toBeCloseTo((84 + 84 + 100 + 52.5) / 4, 5);
    expect(cell(x, 'Q5')).toContain('<v>Loại B</v>');
  });

  it('phần công việc là chữ, không thành công thức', () => {
    expect(cell(x, 'R7')).toContain('=1+1 &lt;b&gt; &amp;');
    expect(cell(x, 'R7')).not.toContain('<f>');
  });

  it('bỏ người không đánh giá; team hết người thì bỏ dòng tên, không đánh số lại', () => {
    expect(x).not.toContain('Người Nghỉ');
    const d = data();
    d.teams[0]!.rows.forEach((r) => (r.excluded = true));
    const y = sheet(d);
    expect(y).not.toContain('Team Một');
    expect(cell(y, 'E6')).toContain('NHÓM 2 (Team Hai)');
    expect(cell(y, 'E10')).toContain('AVERAGE(E7:E9)');
  });

  it('kiểm tra dữ liệu nhập và ô gộp dời theo dòng', () => {
    expect(x).toContain('sqref="N7:N8 N10 N12"');
    expect(x).toContain('sqref="E7:F8 E10:F10 E12:F12"');
    expect(x).toContain('sqref="I7:J8 L7:M8 I10:J10 L10:M10 I12:J12 L12:M12"');
    expect(x).toContain('<dataValidations count="4">');
    for (const m of ['E6:Q6', 'E9:Q9', 'E11:Q11', 'A13:D13', 'A16:E16', 'O16:P16', 'O17:P17', 'D17:G17', 'D21:G21'])
      expect(x).toContain(`<mergeCell ref="${m}"/>`);
    expect(cell(x, 'A21')).toContain('Loại D');
    expect(cell(x, 'O17')).toContain('TP. Hỗ Trợ Khách Hàng');
  });

  it('dòng cao theo phần công việc, tối đa 409', () => {
    const d = data();
    d.teams[0]!.rows[0]!.work = `${'a'.repeat(111)}\n\nb`; // 2 + 1 + 1 dòng
    d.teams[0]!.rows[1]!.work = 'x\n'.repeat(60);
    const y = sheet(d);
    expect(y).toContain('<row r="7" ht="60"');
    expect(y).toContain('<row r="8" ht="409"');
    expect(y).toContain('<row r="10" ht="30"');
  });
});
