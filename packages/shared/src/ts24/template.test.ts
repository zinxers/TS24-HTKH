import { describe, expect, it } from 'vitest';
import {
  TS24_LOG_NOTE_DEFAULT,
  TS24_OPTIONS_MAX,
  TS24_OPTION_FIELDS,
  ts24Abbrev,
  ts24EffectiveTemplate,
  ts24SubjectForTeam,
  ts24Title,
  type Ts24Auto,
  type Ts24TicketTemplate,
} from './template';

const p = (id: number, name: string) => ({ id, name });
const auto: Ts24Auto = {
  abbrev: 'AUTO',
  emailTicketType: p(9, 'Email HT (1500)'),
  tag: p(1, 'Hỗ trợ sử dụng'),
  team: p(2, 'Hỗ trợ kỹ thuật'),
  teamHead: p(3, 'TL'),
  user: p(4, 'Me'),
  subject: p(5, 'S'),
  category: p(6, 'C'),
  subCategory: p(7, 'SC'),
};
const saved: Ts24TicketTemplate = {
  ticketType: p(10, 'TT'),
  tag: p(11, 'T'),
  team: p(12, 'Team cũ'),
  teamHead: null,
  user: null,
  subject: null,
  category: null,
  subCategory: null,
  manual: ['team'],
  kenhCode: 'PI',
  abbrev: 'OLD',
  nhom: 'N',
  logNote: 'x',
};

describe('ts24Abbrev', () => {
  it('chép từ test cũ', () => {
    expect(ts24Abbrev('Phạm Nguyễn Phương Vy')).toBe('PNPVY');
    expect(ts24Abbrev('Phạm Đình Trữ')).toBe('PDTRU');
    expect(ts24Abbrev('  Đặng  Thị Ánh Tuyết ')).toBe('DTATUYET');
    expect(ts24Abbrev('Vy')).toBe('VY');
    expect(ts24Abbrev('Nguyễn Bảo Nguyên Minh')).toBe('NBNMINH');
  });
});

describe('ts24Title / ts24SubjectForTeam', () => {
  it('ghép tiêu đề', () => {
    expect(ts24Title('C', 'PNPVY', '0302030265', '20261110')).toBe('[HT-C]-PNPVY-0302030265-20261110');
    expect(ts24Title('PI', 'PNPVY', '0302030265', '20261110')).toBe('[HT-PI]-PNPVY-0302030265-20261110');
  });
  it('subject theo team', () => {
    expect(ts24SubjectForTeam('iBHXH')).toBe('iBHXH | Bảo hiểm xã hội điện tử');
    expect(ts24SubjectForTeam('TaxOnline')).toBe('TaxOnline | Thuế điện tử');
    expect(ts24SubjectForTeam('iXHD')).toBe('iXHD | Hóa đơn điện tử');
    expect(ts24SubjectForTeam(null)).toBe('');
    expect(ts24SubjectForTeam('toString')).toBe('');
  });
});

describe('ts24EffectiveTemplate', () => {
  it('ticket chưa lưu: tự điền hết', () => {
    const t = ts24EffectiveTemplate('ticket', null, auto);
    expect(t.logNote).toBe(TS24_LOG_NOTE_DEFAULT);
    expect(t.team).toEqual(auto.team);
    expect(t.ticketType).toBeNull();
    expect(t.kenhCode).toBe('C');
    expect(t.abbrev).toBe('AUTO');
    expect(t.manual).toEqual([]);
  });
  it('ticket đã lưu: manual giữ, còn lại theo auto', () => {
    const t = ts24EffectiveTemplate('ticket', saved, auto);
    expect(t.team).toEqual(saved.team);
    expect(t.tag).toEqual(auto.tag);
    expect(t.ticketType).toEqual(saved.ticketType);
    expect(t.abbrev).toBe('AUTO');
    expect(t.kenhCode).toBe('PI');
  });
  it('email: ticketType lấy emailTicketType', () => {
    expect(ts24EffectiveTemplate('email', null, auto).ticketType).toEqual(auto.emailTicketType);
  });
});

describe('option fields', () => {
  it('thứ tự và giới hạn', () => {
    expect(TS24_OPTION_FIELDS).toEqual(['ticketType', 'team', 'subject', 'category', 'subCategory', 'tag']);
    expect(TS24_OPTIONS_MAX).toBe(500);
  });
});
