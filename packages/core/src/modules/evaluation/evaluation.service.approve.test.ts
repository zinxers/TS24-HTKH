import type { ApprovedEvaluation } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../errors';
import type { EvaluationService } from './evaluation.service';
import { AN, EMPTY, Fake, FULL, H, M1, MONTH, saved, T1, T2, uid } from './evaluation.service.fakes';

const captured: ApprovedEvaluation[] = [];
vi.mock('@ts24-htkh/xlsx-report', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@ts24-htkh/xlsx-report')>();
  return {
    ...mod,
    evaluationWorkbook: (t: Uint8Array, d: ApprovedEvaluation) => {
      captured.push(d);
      return mod.evaluationWorkbook(t, d);
    },
  };
});

let fake: Fake;
let service: EvaluationService;
beforeEach(() => {
  fake = new Fake();
  service = fake.service();
});
const approved = () => fake.months.get(MONTH)!.approved!;
const person = (n: number) => approved().teams.flatMap((t) => t.rows).find((r) => r.userId === uid(n));

describe('submit', () => {
  beforeEach(() => {
    fake.put(2, T1);
    fake.put(4, T1);
  });

  it('Quản lý gửi team mình: khóa sửa, ghi audit, version tháng tăng 1', async () => {
    const v = await service.submit(M1, MONTH, T1);
    expect(v).toMatchObject({ version: 1, teams: [{ id: T1, editable: false, submitted: { byName: M1.fullName } }] });
    expect(fake.months.get(MONTH)!.submissions[T1]).toEqual({ by: M1.id, byName: M1.fullName, at: fake.now.toISOString() });
    expect(fake.audits).toEqual([
      { actorId: M1.id, action: 'evaluation.submit', targetId: null, detail: { month: MONTH, teamId: T1 } },
    ]);
  });

  it('team khác, Nhân viên → ForbiddenError; Trưởng phòng gửi thay được', async () => {
    await expect(service.submit(M1, MONTH, T2)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.submit(AN, MONTH, T1)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.submit(H, MONTH, T1)).resolves.toMatchObject({ version: 1 });
  });

  it('thiếu điểm → nêu tên từng người, không ghi', async () => {
    await expect(service.submit(H, MONTH, T2)).rejects.toEqual(new ValidationError('Chưa đủ điểm: Quản Lý Hai, Bình'));
    expect(fake.months.size).toBe(0);
  });

  it('người không đánh giá không cần điểm', async () => {
    fake.put(4, T1, { scores: EMPTY, excluded: true });
    await expect(service.submit(M1, MONTH, T1)).resolves.toMatchObject({ version: 1 });
  });

  it('đã gửi rồi → ConflictError; team không có ai → ValidationError', async () => {
    await service.submit(M1, MONTH, T1);
    await expect(service.submit(M1, MONTH, T1)).rejects.toEqual(new ConflictError('Team này đã gửi'));
    await expect(service.submit(H, MONTH, uid(999))).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('addPerson', () => {
  beforeEach(() => {
    fake.put(2, T1);
    fake.put(4, T1, { work: 'Trực chat' }, '2026-11');
    fake.month({ submissions: fake.sent(T1) });
  });

  it('Trưởng phòng thêm người sót vào team hiện tại, công việc điền từ tháng trước', async () => {
    const v = await service.addPerson(H, MONTH, uid(4));
    expect(fake.row(4)).toMatchObject({ teamId: T1, scores: EMPTY, work: 'Trực chat', version: 1 });
    expect(v).toMatchObject({ version: 2, candidates: [] });
    expect(fake.audits).toEqual([
      { actorId: H.id, action: 'evaluation.add_person', targetId: uid(4), detail: { month: MONTH } },
    ]);
  });

  it('Quản lý → ForbiddenError; người không nằm trong danh sách thêm được → ValidationError', async () => {
    await expect(service.addPerson(M1, MONTH, uid(4))).rejects.toBeInstanceOf(ForbiddenError);
    for (const n of [2, 5, 8, 1, 77]) await expect(service.addPerson(H, MONTH, uid(n))).rejects.toBeInstanceOf(ValidationError);
    expect(fake.rows.size).toBe(2);
  });
});

describe('approve', () => {
  it('chụp bản đã duyệt, tạo dòng Trưởng phòng, audit không có điểm; thiếu Mã NV vẫn được', async () => {
    fake.ready();
    fake.people[3]!.employee_code = null;
    const v = await service.approve(H, MONTH, 5);
    expect(v).toMatchObject({ status: 'approved', version: 6, approvedByName: 'Trưởng Phòng' });
    expect(fake.row(1)).toMatchObject({ teamId: null, scores: EMPTY });
    expect(approved().head).toMatchObject({ userId: uid(1), employeeCode: '01', role: 'head' });
    expect(person(4)).toEqual({
      userId: uid(4), employeeCode: null, fullName: 'An', role: 'staff', scores: FULL, surplus: false, excluded: false, work: '',
    });
    expect(fake.audits).toEqual([{ actorId: H.id, action: 'evaluation.approve', targetId: null, detail: { month: MONTH } }]);
  });

  it('Quản lý → ForbiddenError', async () => {
    fake.ready();
    await expect(service.approve(M1, MONTH, 5)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('version cũ (có người lưu sau khi Trưởng phòng mở trang) → ConflictError, không ghi', async () => {
    fake.ready();
    const seen = (await service.get(H, MONTH)).version;
    await service.save(H, MONTH, { rows: [saved(4, 1, { work: 'Mới' })] });
    await expect(service.approve(H, MONTH, seen)).rejects.toBeInstanceOf(ConflictError);
    expect(approved()).toBeNull();
    expect(fake.audits).toEqual([]);
  });

  it('team chưa gửi → nêu tên team', async () => {
    fake.ready();
    delete fake.months.get(MONTH)!.submissions[T2];
    await expect(service.approve(H, MONTH, 5)).rejects.toEqual(new ValidationError('Chưa gửi: Team 2'));
  });

  it('người thêm sau chưa đủ điểm → nêu tên', async () => {
    fake.ready();
    fake.rows.delete(`${MONTH}/${uid(4)}`);
    const v = await service.addPerson(H, MONTH, uid(4));
    await expect(service.approve(H, MONTH, v.version)).rejects.toEqual(new ValidationError('Chưa đủ điểm: An'));
  });

  it('không còn ai được đánh giá → ValidationError', async () => {
    fake.ready();
    for (const r of fake.rows.values()) r.excluded = true;
    await expect(service.approve(H, MONTH, 5)).rejects.toEqual(new ValidationError('Không có ai được đánh giá'));
  });

  it('duyệt lại: họ tên, chức vụ, tên team giữ bản trước; Mã NV lấy mới nhất, bị gỡ thì giữ mã cũ', async () => {
    fake.ready();
    await service.approve(H, MONTH, 5);
    fake.move(4, 'manager', T2);
    Object.assign(fake.people[3]!, { full_name: 'An Mới', employee_code: 'moi-4' });
    fake.people[4]!.employee_code = null;
    fake.teams = { list: async () => [{ id: T1, name: 'Tên khác' }, { id: T2, name: 'Team 2' }] as never };
    service = fake.service();
    const v = await service.save(H, MONTH, { rows: [saved(4, 1, { surplus: true })] });
    expect(v.status).toBe('changed');
    await service.approve(H, MONTH, v.version);
    expect(approved().teams.map((t) => t.name)).toEqual(['Team 1', 'Team 2']);
    expect(approved().teams[0]!.rows.find((r) => r.userId === uid(4))).toMatchObject({
      fullName: 'An', role: 'staff', employeeCode: 'moi-4', surplus: true,
    });
    expect(person(5)!.employeeCode).toBe('05');
  });
});

describe('file', () => {
  it('Quản lý, Nhân viên → ForbiddenError; chưa duyệt → NotFoundError', async () => {
    fake.ready();
    for (const a of [M1, AN]) await expect(service.file(a, MONTH)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.file(H, MONTH)).rejects.toEqual(new NotFoundError('Tháng này chưa được duyệt'));
  });

  it('đang có thay đổi chưa duyệt lại thì file vẫn là bản đã duyệt', async () => {
    fake.ready();
    fake.put(4, T1, { work: 'Bản duyệt' });
    await service.approve(H, MONTH, 5);
    await service.save(H, MONTH, { rows: [saved(4, 1, { work: 'Đang sửa' })] });
    const { fileName, bytes } = await service.file(H, MONTH);
    expect(fileName).toBe('HTKH - Bảng đánh giá NV Tháng 12 2026.xlsx');
    expect(bytes.length).toBeGreaterThan(0);
    expect(captured.at(-1)!.teams[0]!.rows.map((r) => r.work)).toContain('Bản duyệt');
  });
});
