import { describe, expect, it } from 'vitest';
import {
  ts24AbbrevSchema,
  ts24EmailTemplateSchema,
  ts24LoginSchema,
  ts24SearchSchema,
  ts24TicketTemplateSchema,
} from './ts24';

const p = (id = 1, name = 'a') => ({ id, name });
const email = {
  ticketType: p(),
  tag: p(),
  team: p(),
  teamHead: null,
  user: null,
  subject: null,
  category: null,
  subCategory: null,
  manual: [] as string[],
};
const ticket = { ...email, kenhCode: 'C', abbrev: 'ABC', nhom: '', logNote: '' };

describe('ts24TicketTemplateSchema', () => {
  it('hợp lệ', () => expect(ts24TicketTemplateSchema.safeParse(ticket).success).toBe(true));
  it('thiếu ticketType/tag/team', () => {
    for (const k of ['ticketType', 'tag', 'team']) {
      const r = ts24TicketTemplateSchema.safeParse({ ...ticket, [k]: null });
      expect(r.success).toBe(false);
      expect(r.error?.issues[0]?.message).toBe('Vui lòng chọn Ticket Type, Tags và Team');
    }
  });
  it('abbrev, kenhCode sai', () => {
    expect(ts24TicketTemplateSchema.safeParse({ ...ticket, abbrev: 'Abc' }).success).toBe(false);
    expect(ts24TicketTemplateSchema.safeParse({ ...ticket, kenhCode: 'X' }).success).toBe(false);
  });
  it('abbrev rỗng, có dấu, có số, quá 20 bị chặn với thông báo bản cũ', () => {
    for (const abbrev of ['', 'ÂB', 'A1', 'A'.repeat(21)]) {
      const r = ts24TicketTemplateSchema.safeParse({ ...ticket, abbrev });
      expect(r.error?.issues[0]?.message).toBe('Chỉ chữ cái A-Z không dấu, tối đa 20 chữ');
    }
    expect(ts24AbbrevSchema.safeParse('PDTRU').success).toBe(true);
  });
  it('pick sai', () => {
    expect(ts24TicketTemplateSchema.safeParse({ ...ticket, tag: p(0, 'a') }).success).toBe(false);
    expect(ts24TicketTemplateSchema.safeParse({ ...ticket, tag: p(1, '  ') }).success).toBe(false);
    expect(ts24TicketTemplateSchema.safeParse({ ...ticket, tag: p(1, 'x'.repeat(201)) }).success).toBe(false);
  });
  it('manual ticketType bị chặn, manual abbrev được', () => {
    expect(ts24TicketTemplateSchema.safeParse({ ...ticket, manual: ['ticketType'] }).success).toBe(false);
    expect(ts24TicketTemplateSchema.safeParse({ ...ticket, manual: ['abbrev'] }).success).toBe(true);
  });
  it('nhom, logNote quá dài', () => {
    expect(ts24TicketTemplateSchema.safeParse({ ...ticket, nhom: 'x'.repeat(51) }).success).toBe(false);
    expect(ts24TicketTemplateSchema.safeParse({ ...ticket, logNote: 'x'.repeat(4001) }).success).toBe(false);
  });
});

describe('ts24EmailTemplateSchema', () => {
  it('hợp lệ, manual ticketType được', () => {
    expect(ts24EmailTemplateSchema.safeParse({ ...email, manual: ['ticketType'] }).success).toBe(true);
  });
  it('manual abbrev bị chặn', () => {
    expect(ts24EmailTemplateSchema.safeParse({ ...email, manual: ['abbrev'] }).success).toBe(false);
  });
});

describe('ts24LoginSchema / ts24SearchSchema', () => {
  it('login', () => {
    expect(ts24LoginSchema.safeParse({ password: 'secret-pw' }).success).toBe(true);
    expect(ts24LoginSchema.safeParse({ password: '' }).success).toBe(false);
    expect(ts24LoginSchema.safeParse({ password: 'x'.repeat(201) }).success).toBe(false);
  });
  it('search', () => {
    expect(ts24SearchSchema.safeParse({ field: 'team', q: 'a' }).success).toBe(true);
    expect(ts24SearchSchema.safeParse({ field: 'abbrev', q: 'a' }).success).toBe(false);
    expect(ts24SearchSchema.safeParse({ field: 'team', q: '' }).success).toBe(false);
    expect(ts24SearchSchema.safeParse({ field: 'team', q: '   ' }).success).toBe(false);
  });
});
