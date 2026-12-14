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
