import type { ApprovedEvaluation, EvaluationView } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, ValidationError } from '../../errors';
import type { EvaluationService } from './evaluation.service';
import { AN, EMPTY, Fake, FULL, H, M1, M2, MONTH, S, saved, T1, T2, uid } from './evaluation.service.fakes';

let fake: Fake;
let service: EvaluationService;
beforeEach(() => {
  fake = new Fake();
  service = fake.service();
});
const rowsOf = (v: EvaluationView) => v.teams.flatMap((t) => t.rows);
const find = (v: EvaluationView, n: number) => rowsOf(v).find((r) => r.userId === uid(n));

/** Ảnh chụp đúng bằng dữ liệu của `fake.ready()` và dòng Trưởng phòng. */
function approvedReady(): ApprovedEvaluation {
  const p = (n: number, fullName: string, role: 'head' | 'manager' | 'staff', scores = FULL) => ({
    userId: uid(n), employeeCode: `0${n}`, fullName, role, scores, surplus: false, excluded: false, work: '',
  });
  return {
    month: MONTH,
    head: p(1, 'Trưởng Phòng', 'head', EMPTY),
    teams: [
      { id: T1, name: 'Team 1', rows: [p(2, 'Quản Lý Một', 'manager'), p(4, 'An', 'staff')] },
      { id: T2, name: 'Team 2', rows: [p(3, 'Quản Lý Hai', 'manager'), p(5, 'Bình', 'staff')] },
    ],
  };
}
function approve() {
  fake.ready();
  fake.put(1, null, { scores: EMPTY });
  Object.assign(fake.months.get(MONTH)!, { approved: approvedReady(), approvedAt: '2026-12-25T09:20:00.000Z', approvedByName: 'Trưởng Phòng' });
}

describe('get', () => {
  it('Nhân viên bị chặn; tháng chưa bắt đầu bị từ chối', async () => {
    await expect(service.get(AN, MONTH)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.get(H, '2027-02')).rejects.toEqual(new ValidationError('Tháng này chưa bắt đầu'));
    await expect(service.get(H, '2027-01')).resolves.toMatchObject({ month: '2027-01' });
  });

  it('Trưởng phòng thấy cả phòng, sửa được cả team đã gửi; không ghi gì', async () => {
    fake.put(2, T1);
    fake.put(4, T1);
    fake.month({ submissions: fake.sent(T1) });
    const before = structuredClone([fake.months, fake.rows]);
    const v = await service.get(H, MONTH);
    expect(v).toMatchObject({ status: 'scoring', version: 1, approvedAt: null, head: { userId: uid(1), version: null } });
    expect(v.teams.map((t) => [t.name, t.editable, t.submitted?.byName ?? null, t.rows.length])).toEqual([
      ['Team 1', true, 'Quản Lý', 2],
      ['Team 2', true, null, 2],
    ]);
    expect([fake.months, fake.rows]).toEqual(before);
  });

  it('Quản lý chỉ thấy team mình; hết sửa được khi đã gửi', async () => {
    const v = await service.get(M1, MONTH);
    expect(v).toMatchObject({ version: 0, head: null, candidates: [], teams: [{ id: T1, editable: true }] });
    expect(v.teams).toHaveLength(1);
    fake.put(2, T1);
    fake.month({ submissions: fake.sent(T1) });
    const sent = await service.get(M1, MONTH);
    expect(sent.teams[0]).toMatchObject({ editable: false });
    expect(sent.candidates).toEqual([]);
    expect((await service.get(H, MONTH)).candidates.map((c) => c.fullName)).toEqual(['An']);
  });

  it('tháng đã duyệt: Quản lý thấy bản đã duyệt, không thấy số Trưởng phòng đang sửa', async () => {
    approve();
    fake.put(4, T1, { scores: EMPTY, version: 2 });
    const v = await service.get(M1, MONTH);
    expect(v.status).toBe('approved');
    expect(find(v, 4)!.scores).toEqual(FULL);
    expect(v.teams[0]!.editable).toBe(false);
    expect((await service.get(H, MONTH)).status).toBe('changed');
  });

  it('team trống lúc duyệt mà sau đó có người thì tháng cũ không thành "có thay đổi"', async () => {
    approve();
    const m = fake.months.get(MONTH)!;
    delete m.submissions[T2];
    m.approved!.teams[1]!.rows = [];
    fake.rows.delete(`${MONTH}/${uid(3)}`);
    fake.rows.delete(`${MONTH}/${uid(5)}`);
    const v = await service.get(H, MONTH);
    expect(v.status).toBe('approved');
    expect(v.candidates.map((c) => c.fullName)).toEqual(['Bình', 'Quản Lý Hai']);
  });
});

describe('trạng thái', () => {
  it('đủ team gửi thì sẵn sàng duyệt', async () => {
    fake.ready();
    expect((await service.get(H, MONTH)).status).toBe('ready');
  });

  it.each<[string, () => void, string]>([
    ['không đổi gì', () => {}, 'approved'],
    ['đổi điểm', () => fake.put(4, T1, { scores: { ...FULL, csat: 1 } }), 'changed'],
    ['đổi Loại C', () => fake.put(4, T1, { surplus: true }), 'changed'],
    ['đánh dấu không đánh giá', () => fake.put(4, T1, { excluded: true }), 'changed'],
    ['đổi công việc', () => fake.put(4, T1, { work: 'Mới' }), 'changed'],
    ['đổi công việc Trưởng phòng', () => fake.put(1, null, { scores: EMPTY, work: 'Mới' }), 'changed'],
    ['thêm người', () => fake.put(8, T2), 'changed'],
    ['đổi họ tên, Mã NV', () => void Object.assign(fake.people[3]!, { full_name: 'An Mới', employee_code: '99' }), 'approved'],
  ])('đã duyệt rồi %s', async (_name, change, status) => {
    approve();
    change();
    expect((await service.get(H, MONTH)).status).toBe(status);
  });
});

describe('save', () => {
  it('Quản lý lưu nhiều dòng team mình: version tháng tăng 1, trả view mới', async () => {
    const v = await service.save(M1, MONTH, { rows: [saved(2, null), saved(4, null, { work: 'Trực chat' })] });
    expect(v.version).toBe(1);
    expect(find(v, 4)).toMatchObject({ version: 1, work: 'Trực chat', scores: FULL });
    expect(fake.row(4)).toMatchObject({ teamId: T1 });
    expect(fake.actors.locks).toEqual([M1.id]);
    expect(fake.audits).toEqual([]);
  });

  it.each([
    ['người team khác', M1, 5],
    ['Trưởng phòng', M1, 1],
    ['người lạ', M1, 77],
    ['người lạ (Trưởng phòng lưu)', H, 77],
    ['Nhân viên tự chấm', AN, 4],
  ] as const)('%s → ForbiddenError', async (_name, actor, n) => {
    await expect(service.save(actor, MONTH, { rows: [saved(n, null)] })).rejects.toBeInstanceOf(ForbiddenError);
    expect(fake.rows.size).toBe(0);
  });

  it('team đã gửi: Quản lý bị chặn, Trưởng phòng vẫn sửa được', async () => {
    fake.ready();
    await expect(service.save(M1, MONTH, { rows: [saved(4, 1)] })).rejects.toEqual(
      new ForbiddenError('Bảng đã gửi, chỉ Trưởng phòng sửa được'),
    );
    await expect(service.save(H, MONTH, { rows: [saved(4, 1, { surplus: true })] })).resolves.toMatchObject({ version: 6 });
    expect(fake.row(4)).toMatchObject({ surplus: true, version: 2 });
  });

  it('một dòng lệch version thì không dòng nào được ghi', async () => {
    fake.put(2, T1);
    fake.put(4, T1, { version: 2 });
    await expect(
      service.save(M1, MONTH, { rows: [saved(2, 1, { work: 'Mới' }), saved(4, 1, { work: 'Mới' })] }),
    ).rejects.toEqual(new ConflictError('Bảng đánh giá vừa được sửa ở nơi khác, tải lại trang'));
    expect([fake.row(2)!.work, fake.row(4)!.work]).toEqual(['', '']);
    expect(fake.months.size).toBe(0);
  });

  it('hai Quản lý khác team lưu lần lượt với view cũ đều được', async () => {
    await service.save(M1, MONTH, { rows: [saved(4, null)] });
    await expect(service.save(M2, MONTH, { rows: [saved(5, null)] })).resolves.toMatchObject({ version: 2 });
  });

  it('dòng Trưởng phòng: chỉ giữ phần công việc', async () => {
    const v = await service.save(H, MONTH, { rows: [saved(1, null, { work: 'Điều hành', surplus: true, excluded: true })] });
    expect(v.head).toMatchObject({ work: 'Điều hành', scores: EMPTY, surplus: false, excluded: false, version: 1 });
    expect(fake.row(1)!.teamId).toBeNull();
  });

  it('vai trò bị đổi giữa chừng → chặn', async () => {
    fake.actors.rows.get(M1.id)!.role = 'staff';
    await expect(service.save(M1, MONTH, { rows: [saved(4, null)] })).rejects.toBeInstanceOf(ForbiddenError);
    expect(fake.rows.size).toBe(0);
  });

  it('tháng chưa bắt đầu → ValidationError', async () => {
    await expect(service.save(H, '2027-02', { rows: [saved(4, null)] })).rejects.toBeInstanceOf(ValidationError);
  });

  describe('bàn giao Trưởng phòng giữa tháng', () => {
    beforeEach(() => {
      fake.put(2, T1, { work: 'Việc', version: 3 });
      fake.move(1, 'manager', T1);
      fake.move(2, 'head', null);
    });
    const head = { ...M1, role: 'head' as const, teamId: null };

    it('lần lưu đầu chuyển dòng team thành dòng Trưởng phòng', async () => {
      const v = await service.save(head, MONTH, { rows: [saved(4, null)] });
      expect(fake.row(2)).toMatchObject({ teamId: null, scores: EMPTY, work: 'Việc', version: 4 });
      expect(v.head).toMatchObject({ userId: uid(2), version: 4 });
    });

    it('lưu chính dòng đó thì chỉ ghi một lần', async () => {
      await service.save(head, MONTH, { rows: [saved(2, 3, { work: 'Mới' })] });
      expect(fake.row(2)).toMatchObject({ teamId: null, scores: EMPTY, work: 'Mới', version: 4 });
    });
  });

  it('điểm lẻ lưu nguyên', async () => {
    const le = S([19.9, 18.1, 14.7, 9.3, 8, 7, 7.9, 0.1]);
    await service.save(M1, MONTH, { rows: [saved(4, null, { scores: le })] });
    expect(fake.row(4)!.scores).toEqual(le);
  });
});

it('không đọc team trong lúc transaction đang mở', async () => {
  fake.put(2, T1);
  fake.put(4, T1);
  let inTx = false;
  let reads = 0;
  const { list } = fake.teams;
  fake.teams.list = async () => {
    if (inTx) throw new Error('đọc team trong transaction');
    reads++;
    return list();
  };
  const { transaction } = fake.uow;
  fake.uow.transaction = async (fn) => {
    inTx = true;
    try {
      return await transaction(fn);
    } finally {
      inTx = false;
    }
  };
  await expect(service.submit(M1, MONTH, T1)).resolves.toMatchObject({ version: 1 });
  expect(reads).toBe(1);
});

describe('phần công việc điền sẵn khi chuyển team', () => {
  beforeEach(() => {
    fake.put(4, T1, { work: 'Việc team cũ' }, '2026-11');
    fake.move(4, 'staff', T2);
  });

  it('Phó phòng team mới không thấy chữ team cũ', async () => {
    expect(find(await service.get(M2, MONTH), 4)!.work).toBe('');
  });

  it('Trưởng phòng thêm người vào team đã chốt: cũng để trống', async () => {
    fake.put(3, T2);
    fake.put(5, T2);
    fake.month({ submissions: fake.sent(T2) });
    await service.addPerson(H, MONTH, uid(4));
    expect(fake.row(4)).toMatchObject({ teamId: T2, work: '' });
  });
});

it('phần công việc điền sẵn của tháng đã duyệt theo bản đã duyệt', async () => {
  fake.put(4, T1, { work: 'Đang sửa' }, '2026-11');
  const approved = approvedReady();
  approved.teams[0]!.rows[1]!.work = 'Bản duyệt';
  fake.month();
  fake.months.set('2026-11', { ...fake.months.get(MONTH)!, month: '2026-11', approved });
  expect(find(await service.get(M1, MONTH), 4)!.work).toBe('Bản duyệt');
});
