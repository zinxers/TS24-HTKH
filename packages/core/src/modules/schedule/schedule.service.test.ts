import { describe, expect, it } from 'vitest';
import { AuthError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../errors';
import { recalcFromFirstWeek, type SchedulePlan } from '@ts24-htkh/shared';
import type { ScheduleService } from './schedule.service';
import { Fake, H, M, S, T1, T2, err } from './schedule.service.fakes';

const CONFLICT = new ConflictError('Lịch vừa được sửa ở nơi khác, tải lại trang');

async function created(month = '2027-06') {
  const f = new Fake();
  const svc = f.service();
  const view = await svc.create(H, month);
  return { f, svc, view };
}

describe('ScheduleService.get', () => {
  it('chưa có lịch → none', async () => {
    const f = new Fake();
    expect(await f.service().get(S, '2027-06')).toEqual({
      month: '2027-06',
      status: 'none',
      published: null,
      publishedAt: null,
      publishedByName: null,
      holidays: [],
    });
  });

  it('Trưởng phòng xem tháng chưa có lịch: firstMonth cho biết chưa có tháng nào', async () => {
    const f = new Fake();
    expect((await f.service().get(H, '2027-06')).firstMonth).toBe(true);
    const { svc } = await created();
    expect((await svc.get(H, '2027-07')).firstMonth).toBe(false);
    expect(await svc.get(S, '2027-07')).not.toHaveProperty('firstMonth');
    expect(await svc.get(H, '2027-06')).not.toHaveProperty('firstMonth');
  });

  it('hasPrev: chỉ Trưởng phòng, đúng theo tháng trước', async () => {
    const { svc } = await created();
    expect((await svc.get(H, '2027-06')).hasPrev).toBe(false);
    const jul = await svc.create(H, '2027-07');
    expect(jul.hasPrev).toBe(true);
    expect((await svc.get(H, '2027-07')).hasPrev).toBe(true);
    expect((await svc.get(M, '2027-07')).hasPrev).toBeUndefined();
    expect((await svc.get(S, '2027-07')).hasPrev).toBeUndefined();
  });

  it('Nhân viên không thấy nháp, Trưởng phòng thấy nháp và version', async () => {
    const { svc } = await created();
    const staff = await svc.get(S, '2027-06');
    expect(staff.status).toBe('none');
    expect(staff).not.toHaveProperty('draft');
    expect(staff).not.toHaveProperty('version');
    const head = await svc.get(H, '2027-06');
    expect(head.version).toBe(1);
    expect(head.draft!.people.length).toBe(7);
  });

  it('trạng thái published rồi changed', async () => {
    const { svc } = await created();
    expect((await svc.publish(H, '2027-06', 1)).status).toBe('published');
    const v = await svc.get(H, '2027-06');
    const plan = structuredClone(v.draft!);
    plan.people[3]!.weeks[0] = { sat: !plan.people[3]!.weeks[0]!.sat, pm: null };
    expect((await svc.saveDraft(H, '2027-06', plan, 2)).status).toBe('changed');
    expect((await svc.get(S, '2027-06')).published).not.toBeNull();
  });
});

describe('ScheduleService.create', () => {
  it('chỉ người đang hoạt động, Trưởng phòng ở dòng đầu', async () => {
    const { view } = await created();
    expect(view.draft!.people.map((p) => p.name)).not.toContain('Khóa');
    expect(view.draft!.people[0]!.role).toBe('head');
    expect(view.draft!.people[1]!.name).toBe('Quản Lý Một');
  });

  it('tháng đầu tiên được tạo bất kỳ; tháng cách quãng → ValidationError', async () => {
    const { svc } = await created();
    expect(await err(svc.create(H, '2027-08'))).toEqual(
      new ValidationError('Phải tạo lịch tháng liền trước trước'),
    );
  });

  it('tạo trùng → ConflictError', async () => {
    const { svc } = await created();
    expect(await err(svc.create(H, '2027-06'))).toEqual(new ConflictError('Tháng này đã có lịch'));
  });

  it('tháng sau nối tiếp nháp tháng trước (kể cả chỉnh tay)', async () => {
    const { f, svc } = await created();
    const draft = (await svc.get(H, '2027-06')).draft!;
    const edited = structuredClone(draft);
    const p = edited.people[4]!;
    const last = p.weeks.length - 1;
    p.weeks[last] = p.weeks[last]!.sat ? { sat: false, pm: null } : { sat: true, pm: 0 };
    await svc.saveDraft(H, '2027-06', edited, 1);
    const jul = (await svc.create(H, '2027-07')).draft!;
    for (const x of jul.people) {
      const prev = edited.people.find((y) => y.userId === x.userId)!;
      expect(x.weeks[0]!.sat).toBe(!prev.weeks.at(-1)!.sat);
    }
    expect(f.audits.map((a) => a.action)).toEqual(['schedule.create', 'schedule.create']);
    expect(f.audits[1]).toMatchObject({
      actorId: H.id,
      targetId: null,
      detail: { month: '2027-07' },
    });
  });
});

describe('ScheduleService ghi: quyền và khóa lạc quan', () => {
  it('Quản lý gọi hàm ghi → ForbiddenError', async () => {
    const { svc, view } = await created();
    const forbidden = new ForbiddenError('Chỉ Trưởng phòng được sửa lịch');
    expect(await err(svc.create(M, '2027-07'))).toEqual(forbidden);
    expect(await err(svc.saveDraft(M, '2027-06', view.draft!, 1))).toEqual(forbidden);
    expect(await err(svc.regenerate(M, '2027-06', 1))).toEqual(forbidden);
    expect(await err(svc.recalculate(M, '2027-06', view.draft!, 1))).toEqual(forbidden);
    expect(await err(svc.syncPeople(M, '2027-06', 1))).toEqual(forbidden);
    expect(await err(svc.publish(M, '2027-06', 1))).toEqual(forbidden);
  });

  describe.each([
    ['bị khóa', { status: 'locked' }, AuthError],
    ['thành Quản lý', { role: 'manager', team_id: T1 }, ForbiddenError],
  ])('Trưởng phòng vừa %s', (_n, patch, error) => {
    it.each<[string, (s: ScheduleService, plan: SchedulePlan) => Promise<unknown>]>([
      ['create', (s) => s.create(H, '2027-07')],
      ['saveDraft', (s, plan) => s.saveDraft(H, '2027-06', plan, 1)],
      ['recalculate', (s, plan) => s.recalculate(H, '2027-06', plan, 1)],
      ['regenerate', (s) => s.regenerate(H, '2027-06', 1)],
      ['syncPeople', (s) => s.syncPeople(H, '2027-06', 1)],
      ['publish', (s) => s.publish(H, '2027-06', 1)],
    ])('%s → bị chặn, không ghi gì', async (_name, run) => {
      const { f, svc, view } = await created();
      const before = structuredClone(f.rows);
      f.actors.rows.set(H.id, { ...f.actors.rows.get(H.id)!, ...patch });
      expect(await err(run(svc, view.draft!))).toBeInstanceOf(error);
      expect(f.rows).toEqual(before);
      expect(f.audits.map((a) => a.action)).toEqual(['schedule.create']);
    });
  });

  it('version cũ → ConflictError, nháp không đổi', async () => {
    const { f, svc, view } = await created();
    const edited = structuredClone(view.draft!);
    edited.people[2]!.weeks[0] = { sat: false, pm: null };
    await svc.saveDraft(H, '2027-06', edited, 1);
    const before = structuredClone(f.rows.get('2027-06')!);
    expect(await err(svc.saveDraft(H, '2027-06', view.draft!, 1))).toEqual(CONFLICT);
    expect(await err(svc.regenerate(H, '2027-06', 1))).toEqual(CONFLICT);
    expect(await err(svc.recalculate(H, '2027-06', view.draft!, 1))).toEqual(CONFLICT);
    expect(await err(svc.syncPeople(H, '2027-06', 1))).toEqual(CONFLICT);
    expect(await err(svc.publish(H, '2027-06', 1))).toEqual(CONFLICT);
    expect(f.rows.get('2027-06')).toEqual(before);
  });

  it('tháng chưa có lịch → NotFoundError', async () => {
    const f = new Fake();
    expect(await err(f.service().publish(H, '2027-06', 1))).toEqual(
      new NotFoundError('Tháng này chưa có lịch'),
    );
  });

  it('PUT thiếu người hoặc sai số tuần → ValidationError, nháp không đổi', async () => {
    const { f, svc, view } = await created();
    const msg = new ValidationError('Danh sách người hoặc tuần không khớp bản nháp, tải lại trang');
    const missing = { ...view.draft!, people: view.draft!.people.slice(1) };
    expect(await err(svc.saveDraft(H, '2027-06', missing, 1))).toEqual(msg);
    const weeks = {
      ...view.draft!,
      weeks: view.draft!.weeks.slice(1),
      people: view.draft!.people.map((p) => ({ ...p, weeks: p.weeks.slice(1) })),
    };
    expect(await err(svc.saveDraft(H, '2027-06', weeks, 1))).toEqual(msg);
    expect(await err(svc.recalculate(H, '2027-06', missing, 1))).toEqual(msg);
    expect(await err(svc.recalculate(H, '2027-06', weeks, 1))).toEqual(msg);
    expect(f.rows.get('2027-06')!.version).toBe(1);
  });

  it('PUT chỉ nhận ô từ client; họ tên, vai trò, team giữ theo nháp đã lưu', async () => {
    const { f, svc, view } = await created();
    const old = view.draft!.people.find((p) => p.role === 'staff')!;
    const plan = {
      ...view.draft!,
      people: view.draft!.people.map((p) =>
        p.userId === old.userId
          ? { ...p, name: 'Tên Sửa', role: 'manager' as const, teamId: T2, teamName: 'Khác', weeks: [{ sat: false, pm: null }, ...p.weeks.slice(1)] }
          : p,
      ),
    };
    await svc.saveDraft(H, '2027-06', plan, 1);
    const saved = f.rows.get('2027-06')!.draft.people.find((p) => p.userId === old.userId)!;
    expect(saved).toEqual({ ...old, weeks: [{ sat: false, pm: null }, ...old.weeks.slice(1)] });
  });

  it('regenerate bỏ chỉnh tay; syncPeople thêm người mới', async () => {
    const { f, svc, view } = await created();
    const edited = structuredClone(view.draft!);
    edited.people[2]!.weeks[0] = { sat: !edited.people[2]!.weeks[0]!.sat, pm: null };
    await svc.saveDraft(H, '2027-06', edited, 1);
    expect((await svc.regenerate(H, '2027-06', 2)).draft).toEqual(view.draft);
    f.people[7]!.status = 'active';
    const synced = await svc.syncPeople(H, '2027-06', 3);
    expect(synced.draft!.people.map((p) => p.name)).toContain('Khóa');
    expect(synced.version).toBe(4);
  });

  it('recalculate giữ tuần 1 client gửi (chưa lưu), xếp lại các tuần sau, bỏ họ tên client sửa', async () => {
    const { f, svc, view } = await created();
    const edited = structuredClone(view.draft!);
    const a = edited.people[2]!;
    a.weeks[0] = a.weeks[0]!.sat ? { sat: false, pm: null } : { sat: true, pm: 0 };
    edited.people[3]!.weeks[2] = { sat: !edited.people[3]!.weeks[2]!.sat, pm: null };
    const want = recalcFromFirstWeek(structuredClone(edited), []);
    edited.people[4]!.name = 'Tên Sửa';
    const r = await svc.recalculate(H, '2027-06', edited, 1);
    expect(r.draft).toEqual(want);
    expect(r.version).toBe(2);
    expect(f.rows.get('2027-06')!.draft.people.map((p) => p.name)).not.toContain('Tên Sửa');
    expect(f.audits.filter((x) => x.action !== 'schedule.create')).toEqual([]);
  });

  it('publish ghi audit schedule.publish', async () => {
    const { f, svc } = await created();
    await svc.publish(H, '2027-06', 1);
    expect(f.audits.at(-1)).toMatchObject({
      action: 'schedule.publish',
      actorId: H.id,
      targetId: null,
      detail: { month: '2027-06' },
    });
  });
});

describe('ScheduleService với ngày lễ', () => {
  it('create khi có lễ T3–T6: không ai OFF chiều ngày lễ', async () => {
    const f = new Fake();
    const days = ['2027-06-08', '2027-06-09', '2027-06-10', '2027-06-11'] as never[];
    f.holidayRows = days.map((day) => ({ day, name: 'Lễ' }));
    const view = await f.service().create(H, '2027-06');
    const w = view.draft!.weeks.indexOf('2027-06-11' as never);
    for (const p of view.draft!.people) expect(p.weeks[w]!.pm).toBeNull();
  });

  it('recalculate nháp tháng sau chưa sửa (tuần 1 chạm cao điểm): không đổi ô nào', async () => {
    const { svc } = await created();
    const jul = await svc.create(H, '2027-07');
    expect((await svc.recalculate(H, '2027-07', jul.draft!, 1)).draft).toEqual(jul.draft);
  });

  it('recalculate tránh ngày lễ của tháng', async () => {
    const { f, svc, view } = await created();
    const w = view.draft!.weeks.indexOf('2027-06-25' as never);
    expect(view.draft!.people.some((p) => p.weeks[w]!.pm === 1)).toBe(true);
    f.holidayRows = [{ day: '2027-06-23' as never, name: 'Lễ' }];
    const r = await svc.recalculate(H, '2027-06', view.draft!, 1);
    for (const p of r.draft!.people) expect(p.weeks[w]!.pm).not.toBe(1);
  });

  it('get trả holidays từ thứ Hai tuần đầu đến thứ Bảy tuần cuối', async () => {
    const f = new Fake();
    f.holidayRows = [
      { day: '2027-05-30' as never, name: 'ngoài' },
      { day: '2027-05-31' as never, name: 'đầu' },
      { day: '2027-06-26' as never, name: 'cuối' },
      { day: '2027-06-27' as never, name: 'ngoài' },
    ];
    expect((await f.service().get(S, '2027-06')).holidays).toEqual([
      { day: '2027-05-31', name: 'đầu' },
      { day: '2027-06-26', name: 'cuối' },
    ]);
  });
});

describe('ScheduleService.myWeek', () => {
  it('Chủ nhật 31/01/2027 đọc lịch tháng 2027-02', async () => {
    const f = new Fake();
    const svc = f.service();
    await svc.create(H, '2027-01');
    const feb = await svc.create(H, '2027-02');
    await svc.publish(H, '2027-02', feb.version!);
    f.now = new Date('2027-01-31T03:00:00Z');
    const me = feb.draft!.people.find((p) => p.userId === S.id)!;
    const line = await svc.myWeek(S);
    expect(line).toContain(me.weeks[0]!.sat ? 'làm sáng T7 06/02' : 'nghỉ T7 06/02');
  });

  it('tháng chỉ có nháp → null', async () => {
    const f = new Fake();
    await f.service().create(H, '2027-06');
    expect(await f.service().myWeek(S)).toBeNull();
  });
});
