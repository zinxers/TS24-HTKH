import { act, renderHook } from '@testing-library/react';
import { ts24DraftRows, ts24KenhRows, TS24_NAME_ONLY_MSG, type Ts24EmailExcelRow } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../../lib/api-client';
import { installFakeLocks } from '../../../test/fake-locks';
import { batchRunning } from '../batch-lock';
import type { ReadyTemplate } from '../images/useTicketBatch';
import { emailStatus } from './email-status';
import { useEmailBatch } from './useEmailBatch';

const P = (id: number, name: string) => ({ id, name });
const T: ReadyTemplate = {
  ticketType: P(1, 'Email HT (1500)'), tag: P(2, 'Thông báo'), team: P(3, 'Hỗ trợ kỹ thuật'),
  teamHead: null, user: null, subject: null, category: null, subCategory: null,
  manual: [], kenhCode: 'C', abbrev: 'NM', nhom: 'HT1', logNote: '',
};
const erow = (i: number, p: Partial<Ts24EmailExcelRow> = {}): Ts24EmailExcelRow => ({
  line: i + 1, mst: `M${i}`, email: `a${i}@x.vn`, title: `Tiêu đề ${i}`, body: `Nội dung ${i}`, error: '',
  company: { name: `Cty ${i}`, vat: `M${i}` }, contact: null, newContact: false, lookupError: '', ...p,
});
const sent = (mst: string, mailed: boolean | null = true) => ({
  odooId: 1, name: `TK/${mst}`, warning: '', closed: mailed === true, mailed, contactCreated: false,
});
const file = () => new File(['x'], 'a.xlsx');
const AUTH = new ApiError('TS24_AUTH', 401, 'Phiên TS24 đã hết hạn');

function setup(onAuth = vi.fn(async () => true)) {
  const addRows = vi.fn();
  const hook = renderHook(() => useEmailBatch({ userId: 'u1', addRows, onAuth }));
  return { addRows, onAuth, hook };
}
const load = async (h: ReturnType<typeof setup>['hook'], rows: Ts24EmailExcelRow[]) => {
  vi.spyOn(apiClient.ts24, 'excelEmail').mockResolvedValue(rows);
  await act(() => h.result.current.load(file()));
};
const run = (h: ReturnType<typeof setup>['hook']) => act(() => h.result.current.start({ template: T }));

beforeEach(() => vi.restoreAllMocks());

describe('useEmailBatch', () => {
  it('dòng lỗi hoặc không có khách là err', async () => {
    const { hook } = setup();
    await load(hook, [erow(1), erow(2, { error: 'Thiếu MST' }), erow(3, { company: null, lookupError: 'x' })]);
    expect(hook.result.current.rows.map((r) => r.state)).toEqual(['wait', 'err', 'err']);
  });

  it('lookupError quyết định err: chỉ khớp tên là err, company null không lỗi thì wait', async () => {
    const { hook } = setup();
    await load(hook, [erow(1, { lookupError: TS24_NAME_ONLY_MSG }), erow(2, { company: null })]);
    const rs = hook.result.current.rows;
    expect(rs.map((r) => r.state)).toEqual(['err', 'wait']);
    expect(emailStatus(rs[0]!).text).toBe(`✗ ${TS24_NAME_ONLY_MSG}`);
  });

  it('gửi tuần tự: request thứ hai chỉ bắt đầu sau khi request đầu xong', async () => {
    const { hook } = setup();
    await load(hook, [erow(1), erow(2)]);
    let release!: () => void;
    const send = vi
      .spyOn(apiClient.ts24, 'sendEmail')
      .mockImplementationOnce(() => new Promise((r) => (release = () => r(sent('M1')))))
      .mockImplementationOnce(async () => sent('M2'));
    let p!: Promise<void>;
    act(() => void (p = hook.result.current.start({ template: T })));
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(send).toHaveBeenCalledTimes(1);
    await act(async () => {
      release();
      await p;
    });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('giữ khóa lô suốt lúc chạy, kể cả khi màn đã đóng; xong thì nhả', async () => {
    const uninstall = installFakeLocks();
    const { hook } = setup();
    await load(hook, [erow(1)]);
    let release!: () => void;
    const send = vi.spyOn(apiClient.ts24, 'sendEmail').mockImplementation(() => new Promise((r) => (release = () => r(sent('M1')))));
    let p!: Promise<void>;
    act(() => void (p = hook.result.current.start({ template: T })));
    await vi.waitFor(() => expect(send).toHaveBeenCalled());
    hook.unmount();
    expect(await batchRunning('u1')).toBe(true);
    release();
    await p;
    expect(await batchRunning('u1')).toBe(false);
    uninstall();
  });

  it('payload sendEmail và dòng nháp chỉ khi mailed === true; tổng kết', async () => {
    const { hook, addRows } = setup();
    await load(hook, [erow(1), erow(2), erow(3)]);
    const send = vi
      .spyOn(apiClient.ts24, 'sendEmail')
      .mockResolvedValueOnce(sent('M1'))
      .mockResolvedValueOnce(sent('M2', false))
      .mockResolvedValueOnce(sent('M3', null));
    await run(hook);
    expect(send.mock.calls[0]![0]).toEqual({
      userId: 'u1', mst: 'M1', email: 'a1@x.vn', title: 'Tiêu đề 1', mailBody: 'Nội dung 1',
      ticketType: T.ticketType, tag: T.tag, team: T.team, teamHead: null, user: null, subject: null,
      category: null, subCategory: null,
      draft: { ...ts24KenhRows(T.ticketType.name, T.tag.name, 'C'), count: 1 },
    });
    const kenh = ts24KenhRows(T.ticketType.name, T.tag.name, 'C');
    expect(addRows).toHaveBeenCalledTimes(1);
    expect(addRows).toHaveBeenCalledWith(ts24DraftRows('TK/M1', kenh, 'Tiêu đề 1', 1));
    expect(hook.result.current.summary).toBe('Đã tạo 3 ticket, đã gửi mail 1, đã đóng 1; lỗi 0 dòng.');
  });

  it('request mất: unknown, không gửi lại', async () => {
    const { hook } = setup();
    await load(hook, [erow(1), erow(2)]);
    const send = vi
      .spyOn(apiClient.ts24, 'sendEmail')
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(sent('M2'));
    await run(hook);
    expect(send).toHaveBeenCalledTimes(2);
    expect(hook.result.current.rows.map((r) => r.state)).toEqual(['unknown', 'ok']);
    await run(hook);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('TS24_AUTH: chờ onAuth rồi chạy lại đúng dòng đó', async () => {
    const { hook, onAuth } = setup();
    await load(hook, [erow(1), erow(2)]);
    const send = vi
      .spyOn(apiClient.ts24, 'sendEmail')
      .mockRejectedValueOnce(AUTH)
      .mockImplementation(async (i) => sent(i.mst));
    await run(hook);
    expect(onAuth).toHaveBeenCalledTimes(1);
    expect(send.mock.calls.map((c) => c[0].mst)).toEqual(['M1', 'M1', 'M2']);
    expect(hook.result.current.rows.map((r) => r.state)).toEqual(['ok', 'ok']);
  });
});
