import { describe, expect, it } from 'vitest';
import { TS24_EMAIL_RE, TS24_MAIL_UNSURE_MSG, TS24_NAME_ONLY_MSG, ts24Company, ts24CreateEmailSchema, ts24MailBody, ts24MailMatch, type Ts24PartnerCand } from './email';

describe('TS24_EMAIL_RE', () => {
  it('nhận email hợp lệ, loại email sai', () => {
    expect(TS24_EMAIL_RE.test('a@b.vn')).toBe(true);
    for (const bad of ['a@b', 'a b@c.vn', 'a@b.vn,c@d.vn']) expect(TS24_EMAIL_RE.test(bad)).toBe(false);
  });
});

describe('ts24MailMatch', () => {
  const cands = [
    { id: 1, email: 'A@x.vn; b@x.vn' as string | false },
    { id: 2, email: false as string | false },
  ];
  it('khớp không phân biệt hoa thường, trong ô nhiều email', () => {
    expect(ts24MailMatch(cands, ' b@X.vn ')?.id).toBe(1);
  });
  it('không khớp trả null', () => {
    expect(ts24MailMatch(cands, 'c@x.vn')).toBeNull();
  });
});

describe('ts24MailBody', () => {
  it('escape và đổi xuống dòng', () => {
    expect(ts24MailBody('T', 'a<b> & "c"\r\nd\'e')).toBe('<p><b>T</b></p>a&lt;b&gt; &amp; &quot;c&quot;<br>d&#39;e');
  });
  it('tiêu đề in đậm', () => {
    expect(ts24MailBody('T<1>', 'x')).toBe('<p><b>T&lt;1&gt;</b></p>x');
  });
});

describe('ts24Company', () => {
  const base = { id: 1, name: 'n', vat: false, email: false, is_company: false, parent_id: false } as const;
  const c = (o: Partial<Ts24PartnerCand>): Ts24PartnerCand => ({ ...base, ...o });
  it('lấy công ty đầu tiên', () => {
    expect(ts24Company([c({ is_company: true, id: 5, name: 'Cty', vat: '0301' })])).toEqual({ id: 5, name: 'Cty', vat: '0301' });
  });
  it('không có công ty thì lấy cha của liên hệ', () => {
    expect(ts24Company([c({ parent_id: [7, 'Cty B'] })])).toEqual({ id: 7, name: 'Cty B', vat: '' });
  });
  it('rỗng trả null', () => {
    expect(ts24Company([])).toBeNull();
  });
});

describe('thông báo', () => {
  it('giữ đúng câu chữ, dấu gạch dài U+2014', () => {
    expect(TS24_MAIL_UNSURE_MSG).toBe('Không rõ mail đã được gửi hay chưa \u2014 kiểm tra trên TS24 trước khi gửi lại');
    expect(TS24_NAME_ONLY_MSG).toBe('Không có khách mang đúng MST này (chỉ khớp theo tên) nên không tạo liên hệ mới \u2014 kiểm tra lại MST');
  });
});

describe('ts24CreateEmailSchema', () => {
  const P = (id: number) => ({ id, name: `n${id}` });
  const base = {
    mst: '0301', email: ' a@a.vn ', title: 'T', mailBody: 'B', ticketType: P(1), tag: P(2), team: P(3),
    teamHead: null, user: null, subject: null, category: null, subCategory: null,
    draft: { kenh1: '', kenh2: 'k2', phanLoai: 'p', count: 1 },
  };
  it('nhận dòng hợp lệ, cắt khoảng trắng email', () => {
    const r = ts24CreateEmailSchema.safeParse(base);
    expect(r.success && r.data.email).toBe('a@a.vn');
  });
  it('email sai định dạng', () => {
    const r = ts24CreateEmailSchema.safeParse({ ...base, email: 'a@b' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe('Email không đúng định dạng');
  });
  it('userId tùy chọn, có thì phải là uuid', () => {
    const userId = '00000000-0000-4000-8000-000000000001';
    expect(ts24CreateEmailSchema.parse({ ...base, userId }).userId).toBe(userId);
    expect(ts24CreateEmailSchema.safeParse({ ...base, userId: 'x' }).success).toBe(false);
  });
  it('draft.count chỉ nhận 1', () => {
    expect(ts24CreateEmailSchema.safeParse({ ...base, draft: { ...base.draft, count: 2 } }).success).toBe(false);
  });
});

describe('ts24CreateEmailSchema: độ dài email', () => {
  it('email quá dài: báo đúng một lỗi, không chạy tiếp mẫu định dạng', () => {
    const r = ts24CreateEmailSchema.shape.email.safeParse('a@' + '.'.repeat(20_000) + ',');
    expect(r.error?.issues.map((i) => i.message)).toEqual(['Email quá dài']);
  });
});
