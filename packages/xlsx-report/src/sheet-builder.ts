import { xmlText } from './sheet-xml';

/** Tên cột Excel từ chỉ số 0 (0 = A, 26 = AA). */
export function colName(i: number): string {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Ghép sheetData theo từng dòng; mã kiểu `s` lấy từ file mẫu. Công thức ghi kèm giá trị đã tính. */
export class SheetBuilder {
  private cells = '';
  rows = '';
  merges: string[] = [];

  text(ref: string, s: number, v: string): void {
    this.cells += `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xmlText(v)}</t></is></c>`;
  }
  num(ref: string, s: number, v: number, f?: string): void {
    this.cells += `<c r="${ref}" s="${s}">${f ? `<f>${xmlText(f)}</f>` : ''}<v>${v}</v></c>`;
  }
  /** Công thức trả chữ. */
  str(ref: string, s: number, f: string, v: string): void {
    this.cells += `<c r="${ref}" s="${s}" t="str"><f>${xmlText(f)}</f><v>${xmlText(v)}</v></c>`;
  }
  blank(ref: string, s: number): void {
    this.cells += `<c r="${ref}" s="${s}"/>`;
  }
  row(r: number, ht?: number): void {
    this.rows += `<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${this.cells}</row>`;
    this.cells = '';
  }

  /** Thay sheetData, dimension, mergeCells của sheet mẫu. */
  apply(xml: string, dimension: string): string {
    const merges = `<mergeCells count="${this.merges.length}">${this.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`;
    return xml
      .replace(/<dimension[^>]*\/>/, () => `<dimension ref="${dimension}"/>`)
      .replace(
        /<sheetData\/>|<sheetData>[\s\S]*<\/sheetData>/,
        () => `<sheetData>${this.rows}</sheetData>`,
      )
      .replace(/<mergeCells[\s\S]*?<\/mergeCells>/, () => merges);
  }
}
