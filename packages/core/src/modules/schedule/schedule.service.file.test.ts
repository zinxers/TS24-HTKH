import type { IsoDate, YearPlanRow } from '@ts24-htkh/shared';
import type { ScheduleWorkbookData } from '@ts24-htkh/xlsx-report';
import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, NotFoundError } from '../../errors';
import { Fake, H, M, S, err } from './schedule.service.fakes';

const captured: ScheduleWorkbookData[] = [];
const yearRows: YearPlanRow[][] = [];
vi.mock('@ts24-htkh/xlsx-report', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@ts24-htkh/xlsx-report')>();
  return {
    ...mod,
    scheduleWorkbook: (t: Uint8Array, d: ScheduleWorkbookData) => {
      captured.push(d);
      return mod.scheduleWorkbook(t, d);
    },
    yearPlanWorkbook: (t: Uint8Array, y: number, rows: YearPlanRow[]) => {
      yearRows.push(rows);
      return mod.yearPlanWorkbook(t, y, rows);
    },
  };
});

describe('ScheduleService.file', () => {
  it('Nhân viên tải bản nháp → ForbiddenError', async () => {
    const f = new Fake();
    await f.service().create(H, '2027-06');
    expect(await err(f.service().file(S, '2027-06', 'draft'))).toEqual(
      new ForbiddenError('Chỉ Trưởng phòng được xem bản nháp'),
    );
  });

  it('tải bản công bố khi chưa có lịch hoặc chưa công bố → NotFoundError', async () => {
    const f = new Fake();
    const notFound = new NotFoundError('Tháng này chưa có lịch');
    expect(await err(f.service().file(S, '2027-06', 'published'))).toEqual(notFound);
    await f.service().create(H, '2027-06');
    expect(await err(f.service().file(S, '2027-06', 'published'))).toEqual(notFound);
  });

  it('Trưởng phòng tải bản nháp; Nhân viên tải bản công bố với tên team ngắn', async () => {
    const f = new Fake();
    const svc = f.service();
    await svc.create(H, '2027-06');
    const draft = await svc.file(H, '2027-06', 'draft');
    expect(draft.fileName).toBe('Lich-lam-viec-T6.2027.xlsx');
    expect(draft.bytes.length).toBeGreaterThan(0);
    await svc.publish(H, '2027-06', 1);
    await svc.file(S, '2027-06', 'published');
    const d = captured.at(-1)!;
    expect(d.plan.people.map((p) => p.teamName)).toEqual([
      null,
      'T1',
      'T1',
      'T1',
      'T2',
      'T2',
      'T2',
    ]);
    expect(d.prevLastSatLabel).toBeNull();
    expect(d.planned).toHaveLength(7);
  });

  it('ngày dự kiến trong file là T6 cho người trực T7 (luật OFF chiều mới)', async () => {
    const f = new Fake();
    const svc = f.service();
    await svc.create(H, '2027-06');
    await svc.file(H, '2027-06', 'draft');
    const d = captured.at(-1)!;
    expect(d.planned).toEqual(d.plan.people.map((p) => p.weeks.map((w) => (w.sat ? 3 : null))));
  });

  it('tháng sau có cột T7 tháng trước lấy từ nháp tháng trước', async () => {
    const f = new Fake();
    const svc = f.service();
    await svc.create(H, '2027-06');
    await svc.create(H, '2027-07');
    await svc.file(H, '2027-07', 'draft');
    const d = captured.at(-1)!;
    expect(d.prevLastSatLabel).toBe('T7 T6 (26/06)');
    const jun = (await svc.get(H, '2027-06')).draft!;
    expect(d.prevLastSat[jun.people[0]!.userId]).toBe(jun.people[0]!.weeks.at(-1)!.sat);
  });
  it('bản công bố lấy T7 tháng trước từ bản công bố tháng trước; bản nháp lấy từ nháp', async () => {
    const f = new Fake();
    const svc = f.service();
    await svc.create(H, '2027-06');
    const pub = (await svc.publish(H, '2027-06', 1)).published!;
    const who = pub.people[0]!.userId;
    const sat = pub.people[0]!.weeks.at(-1)!.sat;
    const edited = structuredClone(pub);
    edited.people[0]!.weeks.at(-1)!.sat = !sat;
    await svc.saveDraft(H, '2027-06', edited, 2);
    await svc.create(H, '2027-07');
    await svc.publish(H, '2027-07', 1);
    await svc.file(S, '2027-07', 'published');
    expect(captured.at(-1)!.prevLastSat[who]).toBe(sat);
    await svc.file(H, '2027-07', 'draft');
    expect(captured.at(-1)!.prevLastSat[who]).toBe(!sat);
  });
  it('tháng trước chưa công bố: chỉ Trưởng phòng thấy cột T7 tháng trước', async () => {
    const f = new Fake();
    const svc = f.service();
    const jun = (await svc.create(H, '2027-06')).draft!;
    await svc.create(H, '2027-07');
    await svc.publish(H, '2027-07', 1);
    for (const who of [S, M]) {
      await svc.file(who, '2027-07', 'published');
      expect(captured.at(-1)).toMatchObject({ prevLastSatLabel: null, prevLastSat: {} });
    }
    await svc.file(H, '2027-07', 'published');
    const d = captured.at(-1)!;
    expect(d.prevLastSatLabel).toBe('T7 T6 (26/06)');
    expect(d.prevLastSat[jun.people[0]!.userId]).toBe(jun.people[0]!.weeks.at(-1)!.sat);
  });
  it('ngày dự kiến giống nhau ở file công bố và file nháp', async () => {
    const f = new Fake();
    const svc = f.service();
    await svc.create(H, '2027-06');
    const pub = (await svc.publish(H, '2027-06', 1)).published!;
    const edited = structuredClone(pub);
    for (const p of edited.people) {
      const w = p.weeks.findLast((x) => x.sat);
      if (w) w.pm = (((w.pm ?? 0) + 1) % 4) as 0 | 1 | 2 | 3;
    }
    await svc.saveDraft(H, '2027-06', edited, 2);
    await svc.create(H, '2027-07');
    await svc.publish(H, '2027-07', 1);
    await svc.file(H, '2027-07', 'draft');
    const draftPlanned = captured.at(-1)!.planned;
    await svc.file(S, '2027-07', 'published');
    expect(captured.at(-1)!.planned).toEqual(draftPlanned);
  });
});

describe('ScheduleService.file với ngày lễ', () => {
  it('truyền ngày lễ của tháng vào file', async () => {
    const f = new Fake();
    f.holidayRows = [{ day: '2027-06-11' as never, name: 'Lễ' }];
    await f.service().create(H, '2027-06');
    captured.length = 0;
    await f.service().file(H, '2027-06', 'draft');
    expect(captured[0]!.holidays).toEqual([{ day: '2027-06-11', name: 'Lễ' }]);
  });
});

describe('ScheduleService.yearPlanFile', () => {
  it('Quản lý, Nhân viên → ForbiddenError', async () => {
    const f = new Fake();
    for (const who of [M, S])
      expect(await err(f.service().yearPlanFile(who, 2027))).toEqual(
        new ForbiddenError('Chỉ Trưởng phòng được sửa lịch'),
      );
  });

  it('Trưởng phòng tải file 2027 không lễ: 17 dòng', async () => {
    const r = await new Fake().service().yearPlanFile(H, 2027);
    expect(r.fileName).toBe('Ke-hoach-lich-lam-viec-2027.xlsx');
    expect(r.bytes.length).toBeGreaterThan(0);
    expect(yearRows.at(-1)).toHaveLength(17);
  });

  it('chỉ tính ngày lễ trong yearPlanRange', async () => {
    const f = new Fake();
    f.holidayRows = [
      { day: '2027-01-01' as IsoDate, name: 'Tết Dương lịch' },
      { day: '2028-01-03' as IsoDate, name: 'Ngoài khoảng' },
    ];
    await f.service().yearPlanFile(H, 2027);
    expect(yearRows.at(-1)).toHaveLength(18);
  });
});
