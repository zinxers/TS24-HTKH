import type { ScheduleWorkbookData } from '@ts24-htkh/xlsx-report';
import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, NotFoundError } from '../../errors';
import { Fake, H, S, err } from './schedule.service.fakes';

const captured: ScheduleWorkbookData[] = [];
vi.mock('@ts24-htkh/xlsx-report', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@ts24-htkh/xlsx-report')>();
  return {
    ...mod,
    scheduleWorkbook: (t: Uint8Array, d: ScheduleWorkbookData) => {
      captured.push(d);
      return mod.scheduleWorkbook(t, d);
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
});
