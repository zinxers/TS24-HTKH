import { describe, expect, it } from 'vitest';
import {
  TS24_IMAGE_MAX_B64,
  fillTs24LogNote,
  parseTs24ImageName,
  ts24CloseSchema,
  ts24CreateTicketSchema,
  ts24DraftRows,
  ts24KenhRows,
  ts24LookupSchema,
  ts24MstQuery,
  ts24NoteHtml,
  ts24PickPartner,
  ts24Stamp,
} from './ticket';

const MSG = 'MST-C|PI-Nội dung.jpg';

describe('parseTs24ImageName', () => {
  it('valid', () => {
    expect(parseTs24ImageName('0302030265-C-ht đăng ký mã đơn vị mới cấp.jpg')).toEqual({
      ok: true, mst: '0302030265', kenhCode: 'C', noiDung: 'ht đăng ký mã đơn vị mới cấp',
    });
    expect(parseTs24ImageName('0312241579-pi- ht-đăng ký - lỗi .PNG')).toEqual({
      ok: true, mst: '0312241579', kenhCode: 'PI', noiDung: 'ht-đăng ký - lỗi',
    });
    expect(parseTs24ImageName('0101234567-001-C-ht đăng ký.jpg')).toMatchObject({ mst: '0101234567-001', kenhCode: 'C' });
    expect(parseTs24ImageName('ABC-pi-x-y.png')).toMatchObject({ mst: 'ABC', kenhCode: 'PI', noiDung: 'x-y' });
    expect(parseTs24ImageName('030203026-C-x.jpg')).toMatchObject({ ok: true });
  });
  it('invalid', () => {
    for (const n of ['0302030265-X-abc.jpg', '-C-abc.jpg', '0302030265-C-.jpg', '0302030265-C-   .jpg', 'a.gif', '0302030265-C-x.gif', '', null]) {
      const r = parseTs24ImageName(n);
      expect(r.ok).toBe(false);
      expect(r.ok === false && r.error).toContain(MSG);
    }
  });
});

describe('ts24KenhRows', () => {
  const k = ts24KenhRows;
  it('maps ticket type and tag', () => {
    expect(k('Teamviewer HT (2600)', 'Hỗ trợ sử dụng', 'C')).toEqual({
      kenh1: 'Chat Nhận thông tin', kenh2: 'Teamviewer Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng',
    });
    const pi = k('Điện thoại HT (1000)', 'Hỗ trợ sử dụng', 'PI');
    expect(pi.kenh1).toBe('PI Nhận thông tin');
    expect(pi.kenh2).toBe('PI Hoàn Thành');
    expect(k('Điện thoại HT (1000)', 'Hỗ trợ sử dụng', 'C').kenh2).toBe('Chat Hoàn Thành');
    expect(k('Email HT (1500)', '', 'C').kenh2).toBe('Email Hoàn Thành');
    expect(k('Chat HT (1700)', '', 'C').kenh2).toBe('Chat Hoàn Thành');
    expect(k('CSKH (5000)', '', 'C').kenh2).toBe('Chăm sóc KH');
    expect(k('Trường hợp khó iBHXH', '', 'C').kenh2).toBe('Trường hợp khó');
    expect(k('Trường hợp khó Ezbook (4600)', '', 'C').kenh2).toBe('Trường hợp khó');
    expect(k('Loại mới', '', 'C').kenh2).toBe('');
    expect(k('Điện thoại HT (1000)'.normalize('NFD'), 'Hỗ trợ sử dụng'.normalize('NFD'), 'C')).toEqual(
      k('Điện thoại HT (1000)', 'Hỗ trợ sử dụng', 'C'),
    );
    expect(k('CSKH (5000)', 'Lỗi hệ thống', 'C').phanLoai).toBe('Lỗi hệ thống, lỗi tích hợp');
    expect(k('CSKH (5000)', 'Cấu hình phần mềm', 'C').phanLoai).toBe('Cấu hình phần mềm');
    expect(k('CSKH (5000)', 'Tag lạ', 'C').phanLoai).toBe('');
  });
});

describe('ts24Stamp', () => {
  it('uses Asia/Ho_Chi_Minh, not machine zone', () => {
    expect(ts24Stamp('20261110', Date.UTC(2026, 10, 10, 2, 16))).toBe('20261110- 09:16');
  });
});

describe('fillTs24LogNote + ts24NoteHtml', () => {
  const f = (t: string, v: Parameters<typeof fillTs24LogNote>[1]) => ts24NoteHtml(fillTs24LogNote(t, v));
  it('matches legacy HTML', () => {
    expect(f('Họ tên: {hoTen}\n{noiDung}', { hoTen: 'A', noiDung: '<b>x</b> & y' })).toBe('Họ tên: A<br>&lt;b&gt;x&lt;/b&gt; &amp; y');
    expect(f('<p>a & b</p>\r\nc', {})).toBe('&lt;p&gt;a &amp; b&lt;/p&gt;<br>c');
    expect(f('{noiDung}', { noiDung: 'x\ny' })).toBe('x<br>y');
    expect(f('a{nhom}b', {})).toBe('ab');
    expect(f('{hoTen}', { hoTen: '"\'' })).toBe('&quot;&#39;');
  });
  it('fill returns plain text', () => {
    expect(fillTs24LogNote('<a> {hoTen}', { hoTen: '&' })).toBe('<a> &');
  });
});

describe('ts24DraftRows', () => {
  it('always two rows kenh1, kenh2', () => {
    const kr = { kenh1: 'Chat Nhận thông tin', kenh2: 'Teamviewer Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng' };
    const rows = ts24DraftRows('TICKET/1', kr, 'nd');
    expect(rows).toEqual([
      { ticket: 'TICKET/1', kenh: kr.kenh1, phanLoai: kr.phanLoai, noiDung: 'nd' },
      { ticket: 'TICKET/1', kenh: kr.kenh2, phanLoai: kr.phanLoai, noiDung: 'nd' },
    ]);
  });
});

describe('MST helpers', () => {
  it('ts24MstQuery', () => {
    expect(ts24MstQuery('0101234567001')).toBe('0101234567-001');
    expect(ts24MstQuery('0101234567')).toBe('0101234567');
  });
  it('ts24PickPartner', () => {
    expect(ts24PickPartner([])).toBeNull();
    expect(ts24PickPartner(['a'])).toBe('a');
    expect(ts24PickPartner(['a', 'b', 'c'])).toBe('b');
  });
});

describe('schemas', () => {
  it('lookup limits', () => {
    expect(ts24LookupSchema.safeParse({ msts: ['0101234567'] }).success).toBe(true);
    expect(ts24LookupSchema.safeParse({ msts: Array(201).fill('1') }).success).toBe(false);
    expect(ts24LookupSchema.safeParse({ msts: ['1'.repeat(51)] }).success).toBe(false);
    expect(ts24LookupSchema.safeParse({ msts: [] }).success).toBe(false);
  });
  it('close limits', () => {
    expect(ts24CloseSchema.safeParse({ ids: [1] }).success).toBe(true);
    expect(ts24CloseSchema.safeParse({ ids: Array(51).fill(1) }).success).toBe(false);
    expect(ts24CloseSchema.safeParse({ ids: [0] }).success).toBe(false);
  });
  const p = { id: 1, name: 'x' };
  const base = {
    partnerId: 5, mst: '0101234567', kenhCode: 'C', title: 't', noiDung: 'n', logNote: '',
    ticketType: p, tag: p, team: p, teamHead: null, user: null, subject: null, category: null, subCategory: null, image: null,
  };
  it('create ticket', () => {
    expect(ts24CreateTicketSchema.safeParse(base).success).toBe(true);
    const img = { name: 'a.jpg', mimeType: 'image/jpeg', base64: 'QUJD' };
    expect(ts24CreateTicketSchema.safeParse({ ...base, image: img }).success).toBe(true);
    expect(ts24CreateTicketSchema.safeParse({ ...base, image: { ...img, base64: 'QU JD' } }).success).toBe(false);
    expect(ts24CreateTicketSchema.safeParse({ ...base, image: { ...img, base64: 'A'.repeat(TS24_IMAGE_MAX_B64 + 1) } }).success).toBe(false);
    expect(ts24CreateTicketSchema.safeParse({ ...base, image: { ...img, mimeType: 'image/gif' } }).success).toBe(false);
    expect(ts24CreateTicketSchema.safeParse({ ...base, team: null }).success).toBe(false);
    expect(ts24CreateTicketSchema.safeParse({ ...base, ticketType: null }).success).toBe(false);
    expect(ts24CreateTicketSchema.safeParse({ ...base, tag: null }).success).toBe(false);
    expect(ts24CreateTicketSchema.safeParse({ ...base, kenhCode: 'X' }).success).toBe(false);
    expect(ts24CreateTicketSchema.safeParse({ ...base, partnerId: 0 }).success).toBe(false);
  });
});
