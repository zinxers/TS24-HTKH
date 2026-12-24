import { readFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readFirstSheet } from './read-sheet';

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

  it('mục không cần đọc dù lớn vẫn đọc được sheet đầu', () => {
    const sheet = '<row r="1"><c r="A1" t="inlineStr"><is><t>x</t></is></c></row>';
    const big = '\0'.repeat(20_000_001);
    const file = build(sheet, { extra: { 'docProps/big.bin': big, 'xl/worksheets/khac.xml': big } });
    expect(readFirstSheet(file)).toEqual([['x']]);
  }, 30_000); // nén chậm trên CI

  it('từ chối khi tổng các mục phải đọc vượt 20 MB dù từng mục nhỏ hơn', () => {
    const half = ' '.repeat(10_000_000);
    const file = build('<c r="A1" t="s"><v>0</v></c>' + half, { sst: '<si><t>x</t></si>' + half });
    expect(() => readFirstSheet(file)).toThrow('quá lớn');
  }, 30_000);

  it('ô trống bị bỏ thẻ không làm lệch cột', () => {
    const sheet =
      '<row r="2"><c r="A2" t="inlineStr"><is><t>x</t></is></c><c r="C2" t="inlineStr"><is><t>z</t></is></c></row>';
    expect(readFirstSheet(build(sheet))[1]).toEqual(['x', '', 'z']);
  });

  const x1 = '<c r="A1" t="inlineStr"><is><t>x</t></is></c>';

  // Ngưỡng rộng cho CI: đọc một lượt chỉ mất vài ms.
  it.each([
    ['<c mở mà không đóng', build('<c '.repeat(60_000))],
    ['<t> không đóng trong sharedStrings', build(x1, { sst: '<si>' + '<t>'.repeat(60_000) + '</si>' })],
    ['styles.xml', build(x1, { extra: { 'xl/styles.xml': '<numFmt '.repeat(30_000) } })],
    ['workbook.xml', build(x1, { extra: { 'xl/workbook.xml': '<sheet '.repeat(30_000) } })],
  ])('thẻ hỏng lặp nhiều lần không làm treo: %s', (_name, file) => {
    const start = performance.now();
    try {
      readFirstSheet(file);
    } catch {
      // ném cũng được, miễn là xong ngay
    }
    expect(performance.now() - start).toBeLessThan(500);
  });

  it('id quan hệ so sánh nguyên văn, không phải mẫu', () => {
    const wb = `<workbook ${SS}><sheets><sheet name="A" r:id=".*"/></sheets></workbook>`;
    expect(() => readFirstSheet(build(x1, { extra: { 'xl/workbook.xml': wb } }))).toThrow('Không tìm thấy sheet');
  });

  it('ô dài hơn 32.767 ký tự → ném; đúng 32.767 thì đọc được', () => {
    const cell = (n: number) => `<c r="A1" t="inlineStr"><is><t>${'a'.repeat(n)}</t></is></c>`;
    expect(readFirstSheet(build(cell(32_767)))[0]![0]).toHaveLength(32_767);
    expect(() => readFirstSheet(build(cell(32_768)))).toThrow('Ô có nội dung quá dài');
  });

  it('một chuỗi chung lặp ở nhiều ô → chặn theo tổng ký tự', () => {
    const cells = Array.from({ length: 200 }, (_, i) => `<c r="A${i + 1}" t="s"><v>0</v></c>`).join('');
    expect(() => readFirstSheet(build(cells, { sst: `<si><t>${'a'.repeat(30_000)}</t></si>` }))).toThrow('quá lớn');
  });

  it('300 dòng, mỗi dòng 10.000 ký tự vẫn đọc được', () => {
    const cells = Array.from({ length: 300 }, (_, i) => `<c r="A${i + 1}" t="s"><v>0</v></c>`).join('');
    expect(readFirstSheet(build(cells, { sst: `<si><t>${'a'.repeat(10_000)}</t></si>` }))).toHaveLength(300);
  });

  it('định dạng hơn 20 số 0 bị bỏ qua', () => {
    const styles = `<styleSheet><numFmts><numFmt numFmtId="164" formatCode="${'0'.repeat(21)}"/></numFmts><cellXfs><xf numFmtId="164"/></cellXfs></styleSheet>`;
    expect(readFirstSheet(build('<c r="A1" s="0"><v>5</v></c>', { extra: { 'xl/styles.xml': styles } }))).toEqual([['5']]);
  });

  it('thẻ rỗng tự đóng: <v/> là ô trống, <si/> vẫn chiếm một chỗ trong chuỗi chung', () => {
    const sheet = '<c r="A1" t="s"><v/></c><c r="B1" t="s"><v>1</v></c>';
    expect(readFirstSheet(build(sheet, { sst: '<si/><si><t>b</t></si>' }))).toEqual([['', 'b']]);
  });

  it('ô có dữ liệu ở dòng quá xa thì ném, không dựng hàng triệu dòng', () => {
    expect(() => readFirstSheet(build(x1 + '<c r="A1048576"><v>2</v></c>'))).toThrow('quá nhiều dòng');
  });

  it('bỏ qua cột quá xa và ô trống chỉ có định dạng ở xa', () => {
    const sheet = x1 + '<c r="XFD1"><v>2</v></c><c r="AAAAAAAAAA2"><v>3</v></c><c r="A1048576" s="1"/>';
    expect(readFirstSheet(build(sheet))).toEqual([['x']]);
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
