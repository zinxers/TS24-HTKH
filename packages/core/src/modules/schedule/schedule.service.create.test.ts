import { describe, expect, it } from 'vitest';
import { Fake, H } from './schedule.service.fakes';

describe('ScheduleService.create', () => {
  it('khóa tạo lịch trước khi đọc tháng trong transaction', async () => {
    const f = new Fake();
    await f.service().create(H, '2027-06');
    expect(f.txCalls[0]).toBe('lockCreate');
    expect(f.txCalls.indexOf('lockCreate')).toBeLessThan(f.txCalls.indexOf('find'));
  });

  it('khóa người thao tác trước khóa tạo lịch', async () => {
    const f = new Fake();
    let locksBefore: string[] = [];
    f.schedules.lockCreate = async () => void (locksBefore = [...f.actors.locks]);
    await f.service().create(H, '2027-06');
    expect(locksBefore).toEqual([H.id]);
  });
});
