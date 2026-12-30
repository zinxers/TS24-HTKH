// Quy tắc thuần tạo ticket TS24 từ ảnh (chuyển từ Pure.js và Ts24.js của HTKH-KPI).
import { normalizeText } from '../normalize';
import { z } from 'zod';
import { ts24Pick } from '../schemas/ts24';
import { TS24_OPTION_FIELDS, type Ts24OptionField } from './template';

export const TS24_PARALLEL = 4; // đo 2026-12-08, xem docs/specs/ts24.md mục Hiệu năng
/** Request tạo ticket có thể đã tới TS24: không gửi lại, bảo người dùng tự kiểm. */
export const TS24_CREATE_UNSURE_MSG = 'Không rõ ticket đã được tạo hay chưa — kiểm tra trên TS24 trước khi tạo lại';
export const TS24_CLOSE_BATCH = 50;
export const TS24_LOOKUP_MAX = 200;
/** Số khách tối đa lấy về cho mỗi MST khi tra trên TS24. */
export const TS24_PARTNER_MAX = 20;
export const TS24_IMAGE_MAX_SIDE = 1600;
export const TS24_IMAGE_MAX_B64 = 4_000_000;

export type Ts24KenhRows = { kenh1: string; kenh2: string; phanLoai: string };
export type Ts24TicketDraft = { kenh1: string; kenh2: string; phanLoai: string; count: 1 | 2 };
export type Ts24TicketRow = {
  odooId: number;
  name: string;
  title: string;
  noiDung: string;
  draft: Ts24TicketDraft | null;
  status: 'created' | 'closed';
  createdAt: string;
  closedAt: string | null;
};
// stage: null = chưa đọc TS24, "" = không thấy trên TS24
export type Ts24MineTicket = Ts24TicketRow & { stage: string | null };
export type Ts24Mine = { items: Ts24MineTicket[]; synced: string[] };
type Kenh = 'C' | 'PI';

export const ts24Norm = (s: string) => normalizeText(s, 'NFC').replace(/\s+/g, ' ').trim();
const NAME_ERROR = 'Tên ảnh phải có dạng MST-C|PI-Nội dung.jpg (jpg, jpeg, png)';

export function parseTs24ImageName(
  fileName: string | null,
): { ok: true; mst: string; kenhCode: Kenh; noiDung: string } | { ok: false; error: string } {
  const fail = { ok: false, error: NAME_ERROR } as const;
  const m = /^(.*)\.(jpg|jpeg|png)$/i.exec(fileName ?? '');
  if (!m) return fail;
  const base = m[1] as string;
  const k = /-(C|PI)-/i.exec(base);
  if (!k) return fail;
  const mst = base.slice(0, k.index).trim();
  const noiDung = ts24Norm(base.slice(k.index + k[0].length));
  if (!mst || mst.length > 50 || !noiDung) return fail;
  return { ok: true, mst, kenhCode: (k[1] as string).toUpperCase() as Kenh, noiDung };
}

const TAGS: Record<string, string> = {
  'Hỗ trợ sử dụng': 'Hỗ trợ sử dụng',
  'Cấu hình phần mềm': 'Cấu hình phần mềm',
  'Lỗi hệ thống': 'Lỗi hệ thống, lỗi tích hợp',
};

// Loại ticket lạ → kenh2 '' (người dùng chọn trước khi gửi).
export function ts24KenhRows(ticketTypeName: string, tagName: string, kenhCode: Kenh): Ts24KenhRows {
  const t = ts24Norm(ticketTypeName);
  const pi = kenhCode === 'PI';
  let kenh2 = '';
  if (t === 'Điện thoại HT (1000)') kenh2 = pi ? 'PI Hoàn Thành' : 'Chat Hoàn Thành';
  else if (t === 'Email HT (1500)') kenh2 = 'Email Hoàn Thành';
  else if (t === 'Chat HT (1700)') kenh2 = 'Chat Hoàn Thành';
  else if (t === 'Teamviewer HT (2600)') kenh2 = 'Teamviewer Hoàn Thành';
  else if (t === 'CSKH (5000)') kenh2 = 'Chăm sóc KH';
  else if (t.startsWith('Trường hợp khó')) kenh2 = 'Trường hợp khó';
  const tag = ts24Norm(tagName);
  return {
    kenh1: pi ? 'PI Nhận thông tin' : 'Chat Nhận thông tin',
    kenh2,
    phanLoai: Object.hasOwn(TAGS, tag) ? (TAGS[tag] as string) : '',
  };
}

export function ts24Stamp(dateKey: string, timeMs: number): string {
  const hm = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(timeMs));
  return `${dateKey}- ${hm}`;
}

type LogVar = 'hoTen' | 'nhom' | 'noiDung' | 'hinhThuc' | 'tiepNhan' | 'hoanTat';

// Văn bản thuần: điền biến, biến lạ bị xóa. Server dùng ts24NoteHtml để escape.
export function fillTs24LogNote(template: string, vars: Partial<Record<LogVar, string>>): string {
  return template.replace(/\{(hoTen|nhom|noiDung|hinhThuc|tiepNhan|hoanTat)\}/g, (_, k: LogVar) => vars[k] ?? '');
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function ts24NoteHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESC[c] as string).replace(/\r?\n/g, '<br>');
}

export function ts24DraftRows(ticketName: string, kenhRows: Ts24KenhRows, noiDung: string, count: 1 | 2 = 2) {
  const kenhs = count === 1 ? [kenhRows.kenh2] : [kenhRows.kenh1, kenhRows.kenh2];
  return kenhs.map((kenh) => ({ ticket: ticketName, kenh, phanLoai: kenhRows.phanLoai, noiDung }));
}

export const ts24TicketRefSchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(z.string().regex(/^(TICKET\/)?\d{1,12}$/, 'Mã ticket phải có dạng TICKET/123 hoặc số id'));

export const ts24IsClosedStage = (stageId: number, stageName: string): boolean =>
  stageId === 1 || /^(đã đóng|closed)$/i.test(stageName);

export const ts24Fold = (s: string): string =>
  normalizeText(s, 'NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();

export function ts24MstQuery(mst: string): string {
  return /^\d{13}$/.test(mst) ? `${mst.slice(0, 10)}-${mst.slice(10)}` : mst;
}

export function ts24PickPartner<T>(candidates: T[]): T | null {
  return candidates[1] ?? candidates[0] ?? null;
}

export const ts24LookupSchema = z.object({
  msts: z
    .array(z.string().trim().min(1, 'MST không được để trống').max(50, 'MST quá dài'))
    .min(1, 'Cần ít nhất một MST')
    .max(TS24_LOOKUP_MAX, `Tối đa ${TS24_LOOKUP_MAX} MST mỗi lần`),
});

export const ts24CloseSchema = z.object({
  ids: z
    .array(z.number().int('Ticket không hợp lệ').positive('Ticket không hợp lệ'))
    .min(1, 'Cần ít nhất một ticket')
    .max(TS24_CLOSE_BATCH, `Tối đa ${TS24_CLOSE_BATCH} ticket mỗi lần`),
});

const pickOrNull = ts24Pick.nullable();

export const ts24CreateTicketSchema = z.object({
  /** Chủ của lô trên máy gửi; tab mở từ bản cũ không có. */
  userId: z.uuid().optional(),
  kind: z.enum(['image', 'excel'], 'Loại ticket không hợp lệ'),
  autoClose: z.boolean(),
  partnerId: z.number().int('Khách không hợp lệ').positive('Khách không hợp lệ'),
  mst: z.string().min(1, 'Thiếu MST').max(50, 'MST quá dài'),
  kenhCode: z.enum(['C', 'PI'], 'Kênh không hợp lệ'),
  title: z.string().min(1, 'Thiếu tiêu đề').max(200, 'Tiêu đề tối đa 200 ký tự'),
  noiDung: z.string().min(1, 'Thiếu nội dung').max(2000, 'Nội dung tối đa 2000 ký tự'),
  logNote: z.string().max(8000, 'Log note tối đa 8000 ký tự'),
  ticketType: ts24Pick,
  tag: ts24Pick,
  team: ts24Pick,
  teamHead: pickOrNull,
  user: pickOrNull,
  subject: pickOrNull,
  category: pickOrNull,
  subCategory: pickOrNull,
  draft: z.object({
    kenh1: z.string().max(100), kenh2: z.string().max(100), phanLoai: z.string().max(100), count: z.union([z.literal(1), z.literal(2)]),
  }),
  image: z
    .object({
      name: z.string().min(1, 'Ảnh không hợp lệ').max(200, 'Tên ảnh quá dài'),
      mimeType: z.enum(['image/jpeg', 'image/png'], 'Chỉ nhận ảnh jpg hoặc png'),
      base64: z
        .string()
        .max(TS24_IMAGE_MAX_B64, 'Ảnh quá lớn')
        .regex(/^[A-Za-z0-9+/]+={0,2}$/, 'Ảnh không hợp lệ'),
    })
    .nullable(),
});
export type Ts24CreateTicketInput = z.infer<typeof ts24CreateTicketSchema>;
export type Ts24Partner = { id: number; name: string; vat: string; email: string };
/** Kết quả tra khách theo MST (`POST /ts24/partners/lookup`). `candidates`: mọi khách khớp theo thứ tự TS24; rỗng khi không có khách hoặc chỉ có một khách đúng MST. */
export type Ts24LookupItem = {
  mst: string;
  partner: Ts24Partner | null;
  candidates: Ts24Partner[];
  error: string;
};

export const ts24OptionsQuerySchema = z.object({
  field: z.enum(TS24_OPTION_FIELDS as [Ts24OptionField, ...Ts24OptionField[]]),
});

// sync chỉ nhận '1' hoặc '0'; thiếu thì là '0'. Giá trị khác → 400.
export const ts24MineQuerySchema = z.object({
  sync: z.enum(['1', '0']).default('0').transform((v) => v === '1'),
});

export const ts24InfoQuerySchema = z.object({ ref: ts24TicketRefSchema });
