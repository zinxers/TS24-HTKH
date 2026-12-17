import { readFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readFirstSheet, readSheets } from './read-sheet';

const SS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';

function build(sheet: string, opts: { sst?: string; target?: string; extra?: Record<string, string> } = {}): Uint8Array {
  const target = opts.target ?? 'worksheets/sheet1.xml';
  const files: Record<string, Uint8Array> = {
    'xl/workbook.xml': strToU8(
      `<workbook ${SS} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="A" sheetId="1" r:id="rId9"/></sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<Relationships><Relationship Id="rId9" Type="x" Target="${target}"/></Relationships>`,
    ),
    [`xl/${target.replace(/^\//, '').replace(/^xl\//, '')}`]: strToU8(`<worksheet ${SS}><sheetData>${sheet}</sheetData></worksheet>`),
  };
  if (opts.sst) files['xl/sharedStrings.xml'] = strToU8(`<sst ${SS}>${opts.sst}</sst>`);
  for (const [k, v] of Object.entries(opts.extra ?? {})) files[k] = strToU8(v);
  return zipSync(files);
}

describe('readFirstSheet', () => {
  it('đọc chuỗi chia sẻ, inlineStr, số và rich text', () => {
    const sst =
      '<si><t>MST</t></si><si><t>Kênh tiếp nhận</t></si><si><t>Nội dung hỗ trợ</t></si>' +
      '<si><r><t xml:space="preserve">a </t></r><r><t>&amp; b</t></r></si>';
    const sheet =
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>' +
      '<row r="2"><c r="A2"><v>0302030265</v></c><c r="B2" t="inlineStr"><is><t>PI</t></is></c><c r="C2" t="s"><v>3</v></c></row>';
    expect(readFirstSheet(build(sheet, { sst }))).toEqual([
      ['MST', 'Kênh tiếp nhận', 'Nội dung hỗ trợ'],
      ['0302030265', 'PI', 'a & b'],
    ]);
  });

  it('ô số giữ chuỗi trong <v>', () => {
    expect(readFirstSheet(build('<row r="2"><c r="A2"><v>302030265</v></c></row>'))[1]).toEqual(['302030265']);
  });

  it('ô số có định dạng toàn số 0 thì đệm 0 đầu (MST)', () => {
    const styles =
      '<styleSheet><numFmts count="1"><numFmt numFmtId="164" formatCode="0000000000"/></numFmts>' +
      '<cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>';
    const sheet = '<row r="2"><c r="A2" s="1"><v>101234567</v></c><c r="B2" s="0"><v>101234567</v></c><c r="C2"><v>5</v></c></row>';
    expect(readFirstSheet(build(sheet, { extra: { 'xl/styles.xml': styles } }))[1]).toEqual(['0101234567', '101234567', '5']);
  });

  it('bỏ qua mục zip không cần và từ chối mục quá lớn', () => {
    const sheet = '<row r="1"><c r="A1" t="inlineStr"><is><t>x</t></is></c></row>';
    expect(readFirstSheet(build(sheet, { extra: { 'docProps/ok.bin': 'a'.repeat(1000) } }))).toEqual([['x']]);
    const bomb = build(sheet, { extra: { 'docProps/big.bin': '\0'.repeat(50_000_001) } });
    expect(() => readFirstSheet(bomb)).toThrow();
  }, 30_000); // nén 50 MB chậm trên CI

  it('từ chối khi tổng các mục cần đọc vượt 50 MB dù từng mục nhỏ hơn', () => {
    const sheet = '<row r="1"><c r="A1" t="inlineStr"><is><t>x</t></is></c></row>';
    const half = '\0'.repeat(26_000_000);
    const bomb = build(sheet, { extra: { 'xl/worksheets/a.xml': half, 'xl/worksheets/b.xml': half } });
    expect(() => readFirstSheet(bomb)).toThrow('quá lớn');
  }, 30_000);

  it('ô trống bị bỏ thẻ không làm lệch cột', () => {
    const sheet =
      '<row r="2"><c r="A2" t="inlineStr"><is><t>x</t></is></c><c r="C2" t="inlineStr"><is><t>z</t></is></c></row>';
    expect(readFirstSheet(build(sheet))[1]).toEqual(['x', '', 'z']);
  });

  it('sheet đầu theo workbook.xml, không theo tên file', () => {
    const sheet = '<row r="1"><c r="A1" t="inlineStr"><is><t>hai</t></is></c></row>';
    expect(readFirstSheet(build(sheet, { target: '/xl/worksheets/sheet2.xml' }))).toEqual([['hai']]);
    expect(readFirstSheet(build(sheet, { target: 'worksheets/sheet2.xml' }))).toEqual([['hai']]);
  });

  it('file không phải xlsx thì ném', () => {
    expect(() => readFirstSheet(new Uint8Array([1, 2, 3]))).toThrow();
  });

  it('file mẫu', () => {
    const rows = readFirstSheet(readFileSync(new URL('../../../templates/ts24-ticket-mau.xlsx', import.meta.url)));
    expect(rows[0]).toEqual(['MST', 'Kênh tiếp nhận', 'Nội dung hỗ trợ']);
    expect(rows[1]).toEqual(['MST-VD', 'C', 'Xóa dòng ví dụ này']);
  });

  it('file mẫu Email', () => {
    const rows = readFirstSheet(readFileSync(new URL('../../../templates/ts24-email-mau.xlsx', import.meta.url)));
    expect(rows[0]).toEqual(['MST', 'Email', 'Tiêu đề', 'Nội dung email thông báo']);
    expect(rows[1]).toEqual(['MST-VD', 'email@vi-du.vn', 'Tiêu đề ví dụ', 'Xóa dòng ví dụ này']);
  });
});

describe('readSheets', () => {
  it('đọc mọi sheet theo tên tab đã giải mã', () => {
    const wsx = (rows: string) => strToU8(`<worksheet ${SS}><sheetData>${rows}</sheetData></worksheet>`);
    const bytes = zipSync({
      'xl/workbook.xml': strToU8(
        `<workbook ${SS} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="USER" sheetId="1" r:id="rId1"/><sheet name="KPI &amp; Co" sheetId="2" r:id="rId2"/></sheets></workbook>`,
      ),
      'xl/_rels/workbook.xml.rels': strToU8(
        '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="x" Target="worksheets/sheet2.xml"/></Relationships>',
      ),
      'xl/sharedStrings.xml': strToU8(`<sst ${SS}><si><t>u</t></si><si><t>k</t></si></sst>`),
      'xl/worksheets/sheet1.xml': wsx('<row r="1"><c r="A1" t="s"><v>0</v></c></row>'),
      'xl/worksheets/sheet2.xml': wsx('<row r="1"><c r="A1" t="s"><v>1</v></c><c r="B1"><v>7</v></c></row>'),
    });
    const all = readSheets(bytes);
    expect(Object.keys(all)).toEqual(['USER', 'KPI & Co']);
    expect(all['KPI & Co']).toEqual([['k', '7']]);
    expect(readFirstSheet(bytes)).toEqual([['u']]);
  });

  const book = (sheets: string, rels: string, extra: Record<string, string> = {}) => zipSync({
    'xl/workbook.xml': strToU8(`<workbook ${SS} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<Relationships>${rels}</Relationships>`),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet ${SS}><sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData></worksheet>`),
    ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, strToU8(v)])),
  });
  const rel = (id: string, target: string) => `<Relationship Id="${id}" Type="x" Target="${target}"/>`;

  it('tab không có r:id thì báo lỗi nêu tên tab', () => {
    const bytes = book('<sheet name="A" sheetId="1" r:id="rId1"/><sheet name="Hỏng" sheetId="2"/>', rel('rId1', 'worksheets/sheet1.xml'));
    expect(() => readSheets(bytes)).toThrow('Hỏng');
  });

  it('chartsheet (không nằm trong worksheets/) thì bỏ qua', () => {
    const bytes = book(
      '<sheet name="A" sheetId="1" r:id="rId1"/><sheet name="Biểu đồ" sheetId="2" r:id="rId2"/>',
      rel('rId1', 'worksheets/sheet1.xml') + rel('rId2', 'chartsheets/sheet1.xml'),
    );
    expect(Object.keys(readSheets(bytes))).toEqual(['A']);
  });
});
