import { act, renderHook, waitFor } from '@testing-library/react';
import { ts24DraftRows, ts24KenhRows, ts24Stamp, ts24Title, type Ts24ExcelRow } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../../lib/api-client';
import { installFakeLocks } from '../../../test/fake-locks';
import { batchRunning } from '../batch-lock';
import type { ReadyTemplate } from '../images/useTicketBatch';
import { loadLastBatch, saveLastBatch } from './last-batch';
import { useExcelBatch } from './useExcelBatch';

const P = (id: number, name: string) => ({ id, name });
const T: ReadyTemplate = {
  ticketType: P(1, 'Điện thoại HT (1000)'), tag: P(2, 'Hỗ trợ sử dụng'), team: P(3, 'Hỗ trợ kỹ thuật'),
  teamHead: null, user: null, subject: null, category: null, subCategory: null,
  manual: [], kenhCode: 'C', abbrev: 'NM', nhom: 'HT1', logNote: '{hoTen} {tiepNhan} {hoanTat}',
};
const NOW = Date.UTC(2026, 11, 8, 2, 0);
const xrow = (i: number, p: Partial<Ts24ExcelRow> = {}): Ts24ExcelRow => ({
  line: i + 1, mst: `M${i}`, kenhCode: 'C', noiDung: `ND ${i}`, error: '', partner: P(i, `Cty ${i}`), candidates: [], lookupError: '', ...p,
});
const file = (size = 10) => {
  const f = new File(['x'], 'a.xlsx');
  Object.defineProperty(f, 'size', { value: size });
  return f;
};
const created = (mst: string) => ({ odooId: 1, name: `TICKET/${mst}`, warning: '', closed: true });
const AUTH = new ApiError('TS24_AUTH', 401, 'Phiên TS24 đã hết hạn');
const UNSURE = new ApiError('TS24_UNKNOWN', 502, 'Không rõ kết quả');

function setup(onAuth = vi.fn(async () => true)) {
  const addRows = vi.fn();
  const hook = renderHook(() => useExcelBatch({ userId: 'u1', addRows, onAuth }));
  return { addRows, onAuth, hook };
}
const run = (h: ReturnType<typeof setup>['hook'], count: 1 | 2 = 2) =>
  act(() => h.result.current.start({ template: T, dateKey: '08/12', fullName: 'Nguyễn Minh', count }));

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
});

describe('useExcelBatch.load', () => {
  it('file > 4 MB báo lỗi, không gọi API', async () => {
    const read = vi.spyOn(apiClient.ts24, 'excelTicket');
    const { hook } = setup();
    await act(() => hook.result.current.load(file(4 * 1024 * 1024 + 1)));
    expect(hook.result.current.error).toBe('File quá lớn (tối đa 4 MB)');
    expect(read).not.toHaveBeenCalled();
  });

  it('dòng lỗi hoặc không khách là err, còn lại wait; file mới thay danh sách cũ', async () => {
    vi.spyOn(apiClient.ts24, 'excelTicket')
      .mockResolvedValueOnce([xrow(1), xrow(2, { error: 'Thiếu MST' }), xrow(3, { partner: null, lookupError: 'x' })])
      .mockResolvedValueOnce([xrow(9)]);
    const { hook } = setup();
    await act(() => hook.result.current.load(file()));
    expect(hook.result.current.rows.map((r) => r.state)).toEqual(['wait', 'err', 'err']);
    await act(() => hook.result.current.load(file()));
    expect(hook.result.current.rows.map((r) => r.mst)).toEqual(['M9']);
  });

  it('file chậm hơn về sau không ghi đè file mới', async () => {
    let slow!: (v: Ts24ExcelRow[]) => void;
    vi.spyOn(apiClient.ts24, 'excelTicket')
      .mockImplementationOnce(() => new Promise((r) => (slow = r)))
      .mockResolvedValueOnce([xrow(2)]);
    const { hook } = setup();
    let first!: Promise<void>;
    act(() => void (first = hook.result.current.load(file())));
    await act(() => hook.result.current.load(file()));
    await act(async () => {
      slow([xrow(1)]);
      await first;
    });
    expect(hook.result.current.rows.map((r) => r.mst)).toEqual(['M2']);
  });

  it('TS24_AUTH khi đọc: đăng nhập rồi đọc lại đúng một lần', async () => {
    const read = vi.spyOn(apiClient.ts24, 'excelTicket').mockRejectedValue(AUTH);
    const { hook, onAuth } = setup();
    await act(() => hook.result.current.load(file()));
    expect(onAuth).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(2);
    expect(hook.result.current.error).toBe('Phiên TS24 đã hết hạn');
  });
});

describe('useExcelBatch.start', () => {
  it('gửi kind excel, autoClose, count; thêm dòng nháp ngay khi ✓; tổng kết', async () => {
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([xrow(1), xrow(2, { error: 'Thiếu MST' })]);
    const create = vi.spyOn(apiClient.ts24, 'createTicket').mockImplementation(async (i) => created(i.mst));
    const { hook, addRows } = setup();
    await act(() => hook.result.current.load(file()));
    await run(hook, 1);

    const kenh = ts24KenhRows(T.ticketType.name, T.tag.name, 'C');
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]![0]).toMatchObject({
      userId: 'u1', kind: 'excel', autoClose: true, partnerId: 1, mst: 'M1', kenhCode: 'C', noiDung: 'ND 1',
      title: ts24Title('C', 'NM', 'M1', '08/12'),
      draft: { ...kenh, count: 1 },
      logNote: `Nguyễn Minh ${ts24Stamp('08/12', NOW)} ${ts24Stamp('08/12', NOW + 600_000)}`,
      image: null,
    });
    expect(addRows).toHaveBeenCalledWith(ts24DraftRows('TICKET/M1', kenh, 'ND 1', 1));
    expect(hook.result.current.rows[0]).toMatchObject({ state: 'ok', closed: true });
    expect(hook.result.current.summary).toBe('Đã tạo 1 ticket, đóng 1, thêm 1 dòng nháp vào Báo cáo.');
    expect(hook.result.current.phase).toBe('idle');
  });

  it('hết phiên giữa lô: dòng chờ chỉ gửi một lần, dòng unknown không gửi lại', async () => {
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([1, 2, 3, 4, 5, 6].map((i) => xrow(i)));
    let authOnce = true;
    const create = vi.spyOn(apiClient.ts24, 'createTicket').mockImplementation(async (i) => {
      if (i.mst === 'M1' && authOnce) {
        authOnce = false;
        throw AUTH; // TS24 từ chối, chưa tạo gì: gửi lại sau khi đăng nhập là đúng
      }
      if (i.mst === 'M2') throw UNSURE;
      return created(i.mst);
    });
    const { hook, onAuth, addRows } = setup();
    await act(() => hook.result.current.load(file()));
    await run(hook);

    const sent = (mst: string) => create.mock.calls.filter(([i]) => i.mst === mst).length;
    expect(onAuth).toHaveBeenCalledTimes(1);
    expect(sent('M1')).toBe(2);
    for (const m of ['M2', 'M3', 'M4', 'M5', 'M6']) expect(sent(m)).toBe(1);
    expect(hook.result.current.rows.map((r) => r.state)).toEqual(['ok', 'unknown', 'ok', 'ok', 'ok', 'ok']);
    expect(addRows).toHaveBeenCalledTimes(5);
    expect(hook.result.current.summary).toBe('Đã tạo 5 ticket, đóng 5, thêm 10 dòng nháp vào Báo cáo.');

    await run(hook); // chạy lại: không còn dòng chờ, unknown không gửi lại
    expect(create).toHaveBeenCalledTimes(7);
  });

  it('trình duyệt đã đổi tài khoản (409): dòng là lỗi chắc chắn, không phải chưa rõ', async () => {
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([xrow(1)]);
    vi.spyOn(apiClient.ts24, 'createTicket').mockRejectedValue(new ApiError('CONFLICT', 409, 'Tải lại trang rồi gửi lại.'));
    const { hook } = setup();
    await act(() => hook.result.current.load(file()));
    await run(hook);
    expect(hook.result.current.rows[0]).toMatchObject({ state: 'err', error: 'Tải lại trang rồi gửi lại.' });
  });

  it('giữ khóa lô suốt lúc chạy; xong thì nhả', async () => {
    const uninstall = installFakeLocks();
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([xrow(1)]);
    const during: boolean[] = [];
    vi.spyOn(apiClient.ts24, 'createTicket').mockImplementation(async (i) => {
      during.push(await batchRunning('u1'));
      return created(i.mst);
    });
    const { hook } = setup();
    await act(() => hook.result.current.load(file()));
    await run(hook);
    expect(during).toEqual([true]);
    expect(await batchRunning('u1')).toBe(false);
    uninstall();
  });

  it('đóng hộp đăng nhập: dòng còn lại giữ Chờ, tổng kết có "Còn N dòng chờ"', async () => {
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([1, 2].map((i) => xrow(i)));
    vi.spyOn(apiClient.ts24, 'createTicket').mockRejectedValue(AUTH);
    const { hook } = setup(vi.fn(async () => false));
    await act(() => hook.result.current.load(file()));
    await run(hook);
    expect(hook.result.current.rows.map((r) => r.state)).toEqual(['wait', 'wait']);
    expect(hook.result.current.summary).toBe('Đã tạo 0 ticket, đóng 0, thêm 0 dòng nháp vào Báo cáo. Còn 2 dòng chờ.');
  });

  it('đang chạy: start lần hai không gửi lại, clear/load bị bỏ qua', async () => {
    const read = vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([1, 2].map((i) => xrow(i)));
    const gates: (() => void)[] = [];
    const create = vi.spyOn(apiClient.ts24, 'createTicket').mockImplementation(
      (i) => new Promise((ok) => gates.push(() => ok(created(i.mst)))),
    );
    const { hook } = setup();
    await act(() => hook.result.current.load(file()));
    const ctx = { template: T, dateKey: '08/12', fullName: 'Nguyễn Minh', count: 2 as const };
    let first!: Promise<void>;
    await act(async () => {
      first = hook.result.current.start(ctx);
      await hook.result.current.start(ctx);
      hook.result.current.clear();
      await hook.result.current.load(file());
    });
    expect(create).toHaveBeenCalledTimes(2);
    expect(read).toHaveBeenCalledTimes(1);
    await act(async () => {
      gates.forEach((g) => g());
      await first;
    });
    expect(hook.result.current.rows.map((r) => r.state)).toEqual(['ok', 'ok']);
    expect(hook.result.current.summary).toBe('Đã tạo 2 ticket, đóng 2, thêm 4 dòng nháp vào Báo cáo.');
  });

  it('clear xóa danh sách và tổng kết', async () => {
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([xrow(1)]);
    const { hook } = setup();
    await act(() => hook.result.current.load(file()));
    act(() => hook.result.current.clear());
    await waitFor(() => expect(hook.result.current.rows).toEqual([]));
  });
});

it('ghi dòng đang gửi vào máy trước khi gọi createTicket; xong thì bỏ, lỗi thì giữ', async () => {
  vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([1, 2].map((i) => xrow(i)));
  const seen: Record<string, boolean> = {};
  vi.spyOn(apiClient.ts24, 'createTicket').mockImplementation(async (i) => {
    seen[i.mst] = !!loadLastBatch('u1')?.rows.some((r) => r.mst === i.mst && r.state === 'unknown');
    if (i.mst === 'M2') throw new ApiError('TS24', 502, 'TS24 từ chối');
    return created(i.mst);
  });
  const { hook } = setup();
  await act(() => hook.result.current.load(file()));
  expect(loadLastBatch('u1')).toBeNull(); // chỉ đọc file thì chưa có lô
  await run(hook);
  expect(seen).toEqual({ M1: true, M2: true });
  expect(loadLastBatch('u1')!.rows.map((r) => [r.mst, r.state, r.text])).toEqual([['M2', 'err', 'TS24 từ chối']]);
});

it('dropDups bỏ dòng chờ bị trùng, giữ dòng khác', async () => {
  vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([xrow(1), xrow(2, { partner: P(1, 'Cty 1'), dup: 2 }), xrow(3, { error: 'Thiếu MST', dup: 2 })]);
  const { hook } = setup();
  await act(() => hook.result.current.load(file()));
  act(() => hook.result.current.dropDups());
  expect(hook.result.current.rows.map((r) => r.mst)).toEqual(['M1', 'M3']);
});

it('bắt đầu lô mới thì bỏ danh sách của lô trước', async () => {
  localStorage.setItem('ts24-htkh:ts24-last-batch:u1', JSON.stringify({ cu: { at: '2026-12-22T02:41:00.000Z', rows: [{ line: 9, state: 'err' }] } }));
  vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([xrow(1)]);
  vi.spyOn(apiClient.ts24, 'createTicket').mockResolvedValue(created('M1'));
  const { hook } = setup();
  await act(() => hook.result.current.load(file()));
  expect(loadLastBatch('u1')).not.toBeNull();
  await run(hook);
  expect(loadLastBatch('u1')).toBeNull();
});

describe('useExcelBatch.restore', () => {
  const seed = () =>
    saveLastBatch('u1', 'cu', [
      { ...xrow(1), id: 'a', state: 'unknown', closed: false },
      { ...xrow(2), id: 'b', state: 'wait', closed: false },
      { ...xrow(3, { partner: P(2, 'Cty 2'), dup: 3 }), id: 'c', state: 'wait', closed: false },
    ]);
  const waiting = () => loadLastBatch('u1')!.rows.filter((r) => r.state === 'wait');

  it('chỉ nạp dòng chưa gửi, chưa gọi TS24; tạo xong thì dòng chưa rõ của lô cũ còn nhớ', async () => {
    seed();
    const create = vi.spyOn(apiClient.ts24, 'createTicket').mockImplementation(async (i) => created(i.mst));
    const { hook } = setup();
    await act(() => hook.result.current.restore(waiting()));
    expect(hook.result.current.rows.map((r) => [r.mst, r.state, r.dup])).toEqual([['M2', 'wait', undefined], ['M3', 'wait', 3]]);
    expect(hook.result.current.restored).toBe(true);
    expect(create).not.toHaveBeenCalled();
    await run(hook);
    expect(create.mock.calls.map(([i]) => [i.mst, i.partnerId])).toEqual([['M2', 2], ['M3', 2]]);
    expect(loadLastBatch('u1')!.rows.map((r) => r.mst)).toEqual(['M1']);
  });

  it('hai tab nạp cùng danh sách: tab bấm sau bị chặn, không tạo trùng', async () => {
    seed();
    const create = vi.spyOn(apiClient.ts24, 'createTicket').mockImplementation(async (i) => created(i.mst));
    const [a, b] = [setup().hook, setup().hook];
    await act(() => a.result.current.restore(waiting()));
    await act(() => b.result.current.restore(waiting()));
    await run(a);
    await run(b);
    expect(create).toHaveBeenCalledTimes(2);
    expect(b.result.current.error).toBe('Danh sách lô trước đã đổi ở tab khác nên không tạo, tránh trùng ticket. Kiểm tra trên TS24.');
  });

  it('lô đang chạy ở tab khác: không cho nạp lại', async () => {
    seed();
    vi.stubGlobal('navigator', { ...navigator, locks: { query: async () => ({ held: [{ name: 'ts24-htkh:ts24-batch:u1' }] }), request: vi.fn() } });
    const { hook } = setup();
    await act(() => hook.result.current.restore(waiting()));
    vi.unstubAllGlobals();
    expect(hook.result.current.rows).toEqual([]);
    expect(hook.result.current.error).toBe('Một lô đang chạy ở tab khác. Đợi lô đó xong rồi nạp lại.');
  });

  it('dừng giữa chừng rồi tạo tiếp: không nhớ lặp dòng chưa gửi', async () => {
    seed();
    const { hook } = setup();
    vi.spyOn(apiClient.ts24, 'createTicket').mockRejectedValue(AUTH);
    const h2 = setup(vi.fn(async () => false)).hook;
    void hook;
    await act(() => h2.result.current.restore(waiting()));
    await run(h2);
    const left = loadLastBatch('u1')!.rows.filter((r) => r.state === 'wait').length;
    await run(h2);
    expect(loadLastBatch('u1')!.rows.filter((r) => r.state === 'wait')).toHaveLength(left);
    expect(loadLastBatch('u1')!.rows.some((r) => r.mst === 'M1')).toBe(true);
  });

  it('tab cũ dừng lô, tab khác nạp lại và tạo xong: tab cũ bấm Tạo tiếp bị chặn, không trùng ticket', async () => {
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([xrow(1), xrow(2)]);
    const create = vi.spyOn(apiClient.ts24, 'createTicket').mockRejectedValue(AUTH);
    const a = setup(vi.fn(async () => false)).hook;
    await act(() => a.result.current.load(file()));
    await run(a); // hết phiên, không đăng nhập lại: cả hai dòng về chờ
    const b = setup().hook;
    create.mockReset().mockImplementation(async (i) => created(i.mst));
    await act(() => b.result.current.restore(waiting()));
    await run(b);
    await run(a);
    expect(create).toHaveBeenCalledTimes(2);
    expect(a.result.current.error).toMatch(/đã đổi ở tab khác/);
  });

  // Tab `first` tạo rồi chờ đăng nhập lại, tab `late` bấm Tạo đúng lúc đó, rồi `first` đăng nhập xong.
  async function overlap(first: ReturnType<typeof setup>['hook'], late: ReturnType<typeof setup>['hook'], login: () => void) {
    const create = vi.spyOn(apiClient.ts24, 'createTicket').mockReset().mockRejectedValue(AUTH);
    let running!: Promise<void>;
    await act(async () => void (running = first.result.current.start({ template: T, dateKey: '08/12', fullName: 'Nguyễn Minh', count: 2 })));
    expect(first.result.current.phase).toBe('run');
    create.mockReset().mockImplementation(async (i) => created(i.mst));
    await run(late);
    await act(async () => {
      login();
      await running;
    });
    expect(create.mock.calls.map(([i]) => i.mst).sort()).toEqual(['M1', 'M2']);
    expect(late.result.current.error).toMatch(/đã đổi ở tab khác/);
    expect(first.result.current.rows.map((r) => r.state)).toEqual(['ok', 'ok']);
  }

  it.each(['tab cũ tạo tiếp', 'tab nạp lại bấm Tạo'])('lô chờ đăng nhập ở tab kia: %s bị chặn, không trùng ticket', async (late) => {
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([xrow(1), xrow(2)]);
    vi.spyOn(apiClient.ts24, 'createTicket').mockRejectedValue(AUTH);
    let login = () => {};
    const onAuth = vi.fn(() => new Promise<boolean>((r) => (login = () => r(true))));
    const a = setup(onAuth.mockResolvedValueOnce(false)).hook;
    await act(() => a.result.current.load(file()));
    await run(a); // đóng hộp đăng nhập: cả hai dòng về chờ
    const b = setup(onAuth).hook;
    await act(() => b.result.current.restore(waiting()));
    await (late === 'tab cũ tạo tiếp' ? overlap(b, a, () => login()) : overlap(a, b, () => login()));
  });

  it('localStorage hỏng: dừng rồi tạo tiếp vẫn được', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([xrow(1)]);
    const create = vi.spyOn(apiClient.ts24, 'createTicket').mockRejectedValueOnce(AUTH).mockImplementation(async (i) => created(i.mst));
    const { hook } = setup(vi.fn(async () => false));
    await act(() => hook.result.current.load(file()));
    await run(hook);
    await run(hook);
    expect(create).toHaveBeenCalledTimes(2);
    expect(hook.result.current.rows[0]!.state).toBe('ok');
  });
});

describe('useExcelBatch.pickPartner', () => {
  const cands = [21, 22, 23].map((id) => ({ id, name: `Cty ${id}`, vat: 'M', email: '' }));
  const many = (i: number) => xrow(i, { partner: P(22, 'Cty 22'), candidates: cands });
  const partners = (h: ReturnType<typeof setup>['hook']) => h.result.current.rows.map((r) => r.partner);
  const waiting = () => loadLastBatch('u1')!.rows.filter((r) => r.state === 'wait');

  it('chỉ đổi đúng dòng, chỉ lưu id và tên; đang chạy hoặc dòng đã gửi thì không đổi', async () => {
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([many(1), many(2)]);
    const gates: (() => void)[] = [];
    vi.spyOn(apiClient.ts24, 'createTicket').mockImplementation((i) => new Promise((ok) => gates.push(() => ok(created(i.mst)))));
    const { hook } = setup();
    await act(() => hook.result.current.load(file()));
    const id = hook.result.current.rows[0]!.id;
    act(() => hook.result.current.pickPartner(id, cands[0]!));
    expect(partners(hook)).toEqual([P(21, 'Cty 21'), P(22, 'Cty 22')]);

    let first!: Promise<void>;
    await act(async () => void (first = hook.result.current.start({ template: T, dateKey: '08/12', fullName: 'Nguyễn Minh', count: 2 })));
    act(() => hook.result.current.pickPartner(id, cands[2]!));
    expect(partners(hook)[0]).toEqual(P(21, 'Cty 21'));
    await act(async () => {
      gates.forEach((g) => g());
      await first;
    });
    expect(hook.result.current.rows[0]!.state).toBe('ok');
    act(() => hook.result.current.pickPartner(id, cands[2]!));
    expect(partners(hook)[0]).toEqual(P(21, 'Cty 21'));
  });

  it('dừng giữa lô, đổi khách rồi nạp lại ở lần mở sau: còn danh sách khách, tạo bằng khách đã chọn', async () => {
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([many(1), many(2)]);
    const create = vi.spyOn(apiClient.ts24, 'createTicket').mockRejectedValue(AUTH);
    const a = setup(vi.fn(async () => false)).hook;
    await act(() => a.result.current.load(file()));
    act(() => a.result.current.pickPartner(a.result.current.rows[0]!.id, cands[0]!)); // trước khi chạy
    await run(a);
    act(() => a.result.current.pickPartner(a.result.current.rows[1]!.id, cands[2]!)); // sau khi dừng
    a.unmount();

    create.mockReset().mockImplementation(async (i) => created(i.mst));
    const b = setup().hook;
    await act(() => b.result.current.restore(waiting()));
    expect(b.result.current.rows.map((r) => r.candidates)).toEqual([cands, cands]);
    await run(b);
    expect(create.mock.calls.map(([i]) => i.partnerId)).toEqual([21, 23]);
  });

  it('nạp lại, đổi khách rồi đóng tab trước khi Tạo: lần sau nạp lại đúng khách đã đổi', async () => {
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([many(1), many(2)]);
    const create = vi.spyOn(apiClient.ts24, 'createTicket').mockRejectedValue(AUTH);
    const a = setup(vi.fn(async () => false)).hook;
    await act(() => a.result.current.load(file()));
    await run(a);
    const b = setup().hook;
    await act(() => b.result.current.restore(waiting()));
    act(() => b.result.current.pickPartner(b.result.current.rows[1]!.id, cands[0]!));
    act(() => b.result.current.pickPartner(b.result.current.rows[1]!.id, cands[2]!));
    b.unmount();
    expect(waiting().map((r) => r.khach)).toEqual(['Cty 22', 'Cty 23']);

    create.mockReset().mockImplementation(async (i) => created(i.mst));
    const c = setup().hook;
    await act(() => c.result.current.restore(waiting()));
    await run(c);
    await run(a); // tab đầu còn danh sách cũ: không được tạo lại
    expect(create.mock.calls.map(([i]) => i.partnerId)).toEqual([22, 23]);
  });

  it('lô nhớ từ bản cũ không có danh sách khách: vẫn nạp lại được', async () => {
    const send = { kenhCode: 'C', partner: P(22, 'Cty 22') };
    localStorage.setItem('ts24-htkh:ts24-last-batch:u1', JSON.stringify({ cu: { at: '2026-12-24T02:41:00.000Z', rows: [{ line: 2, mst: 'M1', khach: 'Cty 22', noiDung: 'ND', state: 'wait', text: 'Chưa gửi', send }] } }));
    const { hook } = setup();
    await act(() => hook.result.current.restore(waiting()));
    expect(hook.result.current.rows).toMatchObject([{ partner: send.partner, candidates: [] }]);
  });

  it('dropDups giữ dòng trùng đã chọn khách khác', async () => {
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([many(1), { ...many(1), line: 3, dup: 2 }, { ...many(1), line: 4, dup: 2 }]);
    const { hook } = setup();
    await act(() => hook.result.current.load(file()));
    act(() => hook.result.current.pickPartner(hook.result.current.rows[1]!.id, cands[0]!));
    act(() => hook.result.current.dropDups());
    expect(hook.result.current.rows.map((r) => r.line)).toEqual([2, 3]);
  });

  it('tab khác đã tạo các dòng chưa gửi: đổi khách ở tab cũ không đưa dòng trở lại, không tạo trùng', async () => {
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([many(1)]);
    const create = vi.spyOn(apiClient.ts24, 'createTicket').mockRejectedValue(AUTH);
    const a = setup(vi.fn(async () => false)).hook;
    await act(() => a.result.current.load(file()));
    await run(a);
    create.mockReset().mockImplementation(async (i) => created(i.mst));
    const b = setup().hook;
    await act(() => b.result.current.restore(waiting()));
    await run(b);
    act(() => a.result.current.pickPartner(a.result.current.rows[0]!.id, cands[0]!));
    await run(a);
    expect(create).toHaveBeenCalledTimes(1);
    expect(loadLastBatch('u1')).toBeNull();
    expect(a.result.current.error).toMatch(/đã đổi ở tab khác/);
  });

  it('tab khác đang chạy dở các dòng đó (chờ đăng nhập): đổi khách ở tab cũ không giành lại dòng, không tạo trùng', async () => {
    vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue([many(1)]);
    const create = vi.spyOn(apiClient.ts24, 'createTicket').mockRejectedValue(AUTH);
    const a = setup(vi.fn(async () => false)).hook;
    await act(() => a.result.current.load(file()));
    await run(a);

    let login!: (ok: boolean) => void;
    const b = setup(vi.fn(() => new Promise<boolean>((r) => (login = r)))).hook;
    await act(() => b.result.current.restore(waiting()));
    let running!: Promise<void>;
    await act(async () => void (running = b.result.current.start({ template: T, dateKey: '08/12', fullName: 'Nguyễn Minh', count: 2 })));
    await waitFor(() => expect(login).toBeDefined());
    act(() => a.result.current.pickPartner(a.result.current.rows[0]!.id, cands[0]!));
    create.mockReset().mockImplementation(async (i) => created(i.mst));
    await act(async () => {
      login(true);
      await running;
    });
    await run(a);
    expect(create.mock.calls.map(([i]) => i.partnerId)).toEqual([22]);
    expect(a.result.current.error).toMatch(/đã đổi ở tab khác/);
  });
});
