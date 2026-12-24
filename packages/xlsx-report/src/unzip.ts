import { Inflate, strFromU8 } from 'fflate';

const MAX_ENTRIES = 1000;
const PUSH = 16_384;
const END_SIG = 0x06054b50;
const ENTRY_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;

const MSG_NOT_XLSX = 'Không phải file xlsx';
const MSG_TOO_BIG = 'Nội dung file quá lớn';

type Entry = { method: number; size: number; local: number };

/**
 * Mở zip và trả hàm đọc từng mục theo tên (undefined khi không có). Chỉ giải nén mục được hỏi.
 * `maxBytes` là trần chung cho mọi lần đọc, tính theo byte giải nén thật chứ không theo kích thước khai báo.
 * shortcut: không đọc zip64 (Excel chỉ dùng cho file trên 4 GB); thêm khi có công cụ khác xuất file nhỏ kiểu zip64.
 */
export function openZip(bytes: Uint8Array, maxBytes: number): (name: string) => Uint8Array | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = readDirectory(bytes, view);
  let used = 0;
  const spend = (n: number): void => {
    if ((used += n) > maxBytes) throw new Error(MSG_TOO_BIG);
  };

  return (name) => {
    const entry = entries.get(name);
    if (!entry) return undefined;
    const data = packedData(bytes, view, entry);
    if (entry.method === 0) {
      spend(data.length);
      return data;
    }
    if (entry.method === 8) return inflate(data, spend);
    throw new Error(MSG_NOT_XLSX);
  };
}

function readDirectory(bytes: Uint8Array, view: DataView): Map<string, Entry> {
  const end = findEnd(view);
  const count = view.getUint16(end + 10, true);
  if (count > MAX_ENTRIES) throw new Error('File có quá nhiều mục');
  const entries = new Map<string, Entry>();
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < count; i++) {
    expectRecord(view, at, 46, ENTRY_SIG);
    const nameEnd = at + 46 + view.getUint16(at + 28, true);
    entries.set(strFromU8(bytes.subarray(at + 46, nameEnd)), {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      local: view.getUint32(at + 42, true),
    });
    at = nameEnd + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

/** Bản ghi cuối nằm trong 65.557 byte cuối: 22 byte cố định và ghi chú tối đa 65.535 byte. */
function findEnd(view: DataView): number {
  const last = view.byteLength - 22;
  for (let at = last; at >= Math.max(0, last - 65_535); at--) {
    if (view.getUint32(at, true) === END_SIG) return at;
  }
  throw new Error(MSG_NOT_XLSX);
}

function expectRecord(view: DataView, at: number, length: number, signature: number): void {
  if (at + length > view.byteLength || view.getUint32(at, true) !== signature) throw new Error(MSG_NOT_XLSX);
}

/** Độ dài lấy từ danh mục: zip ghi kiểu luồng để trống độ dài trong header cục bộ. */
function packedData(bytes: Uint8Array, view: DataView, { size, local }: Entry): Uint8Array {
  expectRecord(view, local, 30, LOCAL_SIG);
  const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
  if (start + size > bytes.length) throw new Error(MSG_NOT_XLSX);
  return bytes.subarray(start, start + size);
}

/** Đẩy từng khúc nhỏ để dừng ngay khi vượt trần. */
function inflate(data: Uint8Array, spend: (n: number) => void): Uint8Array {
  const chunks: Uint8Array[] = [];
  let total = 0;
  const stream = new Inflate((chunk) => {
    spend(chunk.length);
    chunks.push(chunk);
    total += chunk.length;
  });
  for (let i = 0; i < data.length; i += PUSH) stream.push(data.subarray(i, i + PUSH), i + PUSH >= data.length);
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
