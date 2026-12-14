import { z } from 'zod';
import { ts24Pick } from '../schemas/ts24';

export const TS24_EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

export const TS24_MAIL_UNSURE_MSG = 'Không rõ mail đã được gửi hay chưa — kiểm tra trên TS24 trước khi gửi lại';
export const TS24_NAME_ONLY_MSG = 'Không có khách mang đúng MST này (chỉ khớp theo tên) nên không tạo liên hệ mới — kiểm tra lại MST';

export type Ts24PartnerCand = {
  id: number;
  name: string;
  vat: string | false;
  email: string | false;
  is_company: boolean;
  parent_id: [number, string] | false;
};

/** Liên hệ đã có email này (ô email của TS24 có thể chứa nhiều địa chỉ, tách bằng , ; hoặc khoảng trắng), không có thì null. */
export function ts24MailMatch<T extends { email: string | false }>(candidates: T[], email: string): T | null {
  const to = email.trim().toLowerCase();
  return candidates.find((c) => String(c.email || '').toLowerCase().split(/[,;\s]+/).includes(to)) ?? null;
}

const HTML_ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function ts24MailHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => HTML_ESC[c]!).replace(/\r?\n/g, '<br>');
}

export function ts24MailBody(title: string, body: string): string {
  return `<p><b>${ts24MailHtml(title)}</b></p>${ts24MailHtml(body)}`;
}

/** Công ty của các liên hệ khớp MST: công ty đầu tiên, không có thì cha của liên hệ đầu tiên có cha. */
export function ts24Company(candidates: Ts24PartnerCand[]): { id: number; name: string; vat: string } | null {
  const co = candidates.find((c) => c.is_company);
  if (co) return { id: co.id, name: co.name, vat: co.vat || '' };
  const child = candidates.find((c) => Array.isArray(c.parent_id));
  return child && child.parent_id ? { id: child.parent_id[0], name: child.parent_id[1], vat: child.vat || '' } : null;
}

const pickOrNull = ts24Pick.nullable();

/** Một dòng Email thông báo gửi lên `POST /ts24/emails`. */
export const ts24CreateEmailSchema = z.object({
  mst: z.string().min(1, 'Thiếu MST').max(50, 'MST quá dài'),
  email: z.string().trim().max(254, 'Email quá dài').regex(TS24_EMAIL_RE, 'Email không đúng định dạng'),
  title: z.string().min(1, 'Thiếu tiêu đề').max(200, 'Tiêu đề tối đa 200 ký tự'),
  mailBody: z.string().min(1, 'Thiếu nội dung').max(10000, 'Nội dung tối đa 10000 ký tự'),
  ticketType: ts24Pick,
  tag: ts24Pick,
  team: ts24Pick,
  teamHead: pickOrNull,
  user: pickOrNull,
  subject: pickOrNull,
  category: pickOrNull,
  subCategory: pickOrNull,
  draft: z.object({
    kenh1: z.string().max(100), kenh2: z.string().max(100), phanLoai: z.string().max(100), count: z.literal(1),
  }),
});
export type Ts24CreateEmailInput = z.infer<typeof ts24CreateEmailSchema>;
