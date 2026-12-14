import { describe, expect, it } from 'vitest';
import { TS24_EMAIL_RE, ts24Company, ts24MailBody, ts24MailHtml, ts24MailMatch, type Ts24PartnerCand } from './email';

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

describe('ts24MailHtml / ts24MailBody', () => {
  it('escape và đổi xuống dòng', () => {
    expect(ts24MailHtml('a<b> & "c"\r\nd\'e')).toBe('a&lt;b&gt; &amp; &quot;c&quot;<br>d&#39;e');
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
