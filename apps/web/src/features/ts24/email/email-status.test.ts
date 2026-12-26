import { TS24_MAIL_UNSURE_MSG, type Ts24EmailExcelRow } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import type { BatchItem } from '../images/ticket-batch';
import { emailStatus, emailSummary, type EmailRow } from './email-status';

const base: Ts24EmailExcelRow = {
  line: 2, mst: 'M1', email: 'a@x.vn', title: 'T', body: 'B', error: '',
  company: { name: 'Cty', vat: 'M1' }, contact: null, newContact: false, lookupError: '',
};
const row = (p: Partial<BatchItem> & { r?: Partial<Ts24EmailExcelRow> } = {}): EmailRow => {
  const { r, ...item } = p;
  return { id: 'x', state: 'wait', ...base, ...r, ...item };
};
const ok = (result: Partial<NonNullable<BatchItem['result']>>) =>
  row({ state: 'ok', result: { odooId: 1, name: 'TK/1', warning: '', closed: true, mailed: true, ...result } });

describe('emailStatus', () => {
  it('chờ, trùng dòng, đang tạo, lỗi', () => {
    expect(emailStatus(row())).toEqual({ text: 'Chờ', tone: 'wait' });
    expect(emailStatus(row({ r: { dup: 3 } }))).toEqual({ text: 'Chờ — Trùng dòng 3', tone: 'warn' });
    expect(emailStatus(row({ r: { maybeSent: true } }))).toEqual({ text: 'Chờ — Có thể đã gửi trong 7 ngày qua', tone: 'warn' });
    expect(emailStatus(row({ r: { dup: 3, maybeSent: true } })).text).toBe('Chờ — Có thể đã gửi trong 7 ngày qua, Trùng dòng 3');
    expect(emailStatus(row({ state: 'run' }))).toEqual({ text: 'Đang tạo…', tone: 'run' });
    expect(emailStatus(row({ state: 'err', r: { lookupError: 'Không có khách' } })).text).toBe('✗ Không có khách');
    expect(emailStatus(row({ state: 'err', error: 'Lỗi A', r: { lookupError: 'B' } })).text).toBe('✗ Lỗi A');
  });
  it('unknown: không rõ mail', () => {
    expect(emailStatus(row({ state: 'unknown', error: 'Failed to fetch' }))).toEqual({
      text: `? ${TS24_MAIL_UNSURE_MSG} (có thể đã tạo ticket)`, tone: 'unknown',
    });
  });
  it('ok gửi mail và đóng', () => {
    expect(emailStatus(ok({}))).toEqual({ text: '✓ TK/1 đã gửi mail, đã đóng', tone: 'ok' });
    expect(emailStatus(ok({ contactCreated: true })).text).toBe('✓ Đã tạo liên hệ, TK/1 đã gửi mail, đã đóng');
  });
  it('ok gửi mail, đóng lỗi: warn, bỏ phần tiền tố cảnh báo', () => {
    const r = ok({ closed: false, warning: 'Đã tạo ticket TK/1. Không đóng được' });
    expect(emailStatus(r)).toEqual({ text: '✓ TK/1 đã gửi mail — Không đóng được', tone: 'warn' });
  });
  it('chưa đọc được tên ticket: tiền tố cảnh báo dùng id Odoo', () => {
    const r = ok({ name: '', odooId: 7, closed: false, warning: 'Đã tạo ticket id 7 nhưng chưa đóng được: x' });
    expect(emailStatus(r)).toEqual({ text: '✓ Đã tạo đã gửi mail — chưa đóng được: x', tone: 'warn' });
  });
  it('mailed false: chưa gửi mail, chưa thêm dòng nháp', () => {
    const r = ok({ mailed: false, closed: false, warning: 'Đã tạo ticket TK/1 nhưng không gửi được mail' });
    expect(emailStatus(r)).toEqual({ text: '✓ TK/1 — đã tạo nhưng không gửi được mail; chưa thêm dòng nháp', tone: 'warn' });
  });
  it('mailed null: ? và không rõ mail', () => {
    const r = ok({ mailed: null, closed: false, warning: TS24_MAIL_UNSURE_MSG });
    const s = emailStatus(r);
    expect(s.tone).toBe('unknown');
    expect(s.text.startsWith('? ')).toBe(true);
    expect(s.text).toContain(TS24_MAIL_UNSURE_MSG);
    expect(s.text.endsWith('; chưa thêm dòng nháp')).toBe(true);
  });
});

it('emailSummary', () => {
  expect(emailSummary(3, 2, 1, 1, 0)).toBe('Đã tạo 3 ticket, đã gửi mail 2, đã đóng 1; lỗi 1 dòng.');
  expect(emailSummary(1, 1, 1, 0, 2)).toBe('Đã tạo 1 ticket, đã gửi mail 1, đã đóng 1; lỗi 0 dòng; còn 2 dòng chờ.');
});
