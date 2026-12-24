import type { AuditEntry } from '@ts24-htkh/db';
import type { CurrentUser, Holiday, IsoDate } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { AuthError, ConflictError, ForbiddenError, NotFoundError } from '../../errors';
import type { HolidayStore, Repos, UnitOfWork } from '../../unit-of-work';
import { fakeActors } from '../auth/lock-actor.fakes';
import { HolidayService } from './holiday.service';

const d = (s: string) => s as IsoDate;
const actor = (role: CurrentUser['role']): CurrentUser => ({
  id: `00000000-0000-4000-8000-00000000000${role === 'head' ? 1 : role === 'manager' ? 2 : 3}`,
  email: `${role}@example.com`,
  fullName: role,
  role,
  teamId: role === 'head' ? null : 'team-1',
  avatarKey: null,
});
const H = actor('head');
const M = actor('manager');
const S = actor('staff');

class Fake {
  rows: Holiday[] = [];
  audits: AuditEntry[] = [];
  actors = fakeActors(H, M, S);
  holidays: HolidayStore = {
    between: async (from, to) =>
      this.rows
        .filter((h) => h.day >= from && h.day <= to)
        .sort((a, b) => (a.day < b.day ? -1 : 1)),
    insertMany: async (days, name) => {
      if (days.some((x) => this.rows.some((h) => h.day === x)))
        throw Object.assign(new Error('dup'), { code: '23505' });
      this.rows.push(...days.map((day) => ({ day, name })));
    },
    softDeleteDays: async (days) => {
      const n = this.rows.length;
      this.rows = this.rows.filter((h) => !days.includes(h.day));
      return n - this.rows.length;
    },
  };
  uow: UnitOfWork = {
    transaction: async (fn) => {
      const snapshot = [...this.rows];
      try {
        return await fn({
          users: this.actors.users,
          holidays: this.holidays,
          audit: { record: async (e) => void this.audits.push(e) },
        } as Repos);
      } catch (e) {
        this.rows = snapshot;
        throw e;
      }
    },
  };
  service = () => new HolidayService({ holidays: this.holidays, uow: this.uow });
}

const err = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: unknown) => e,
  );

describe('HolidayService', () => {
  it('Quản lý, Nhân viên thêm hoặc bỏ → 403', async () => {
    const f = new Fake();
    for (const a of [M, S]) {
      expect(await err(f.service().add(a, { from: d('2027-01-01'), name: 'Tết' }))).toEqual(
        new ForbiddenError('Chỉ Trưởng phòng được đổi ngày nghỉ'),
      );
      expect(
        await err(f.service().remove(a, { from: d('2027-01-01'), to: d('2027-01-01') })),
      ).toBeInstanceOf(ForbiddenError);
    }
    expect(f.rows).toEqual([]);
  });

  describe.each([
    ['bị khóa', { status: 'locked' }, AuthError],
    ['thành Quản lý', { role: 'manager', team_id: 'team-1' }, ForbiddenError],
  ])('Trưởng phòng vừa %s', (_n, patch, error) => {
    it.each<[string, (s: HolidayService) => Promise<unknown>]>([
      ['add', (s) => s.add(H, { from: d('2027-01-02'), name: 'X' })],
      ['remove', (s) => s.remove(H, { from: d('2027-01-01'), to: d('2027-01-01') })],
    ])('%s → bị chặn, không ghi gì', async (_name, run) => {
      const f = new Fake();
      f.rows = [{ day: d('2027-01-01'), name: 'Tết' }];
      f.actors.rows.set(H.id, { ...f.actors.rows.get(H.id)!, ...patch });
      expect(await err(run(f.service()))).toBeInstanceOf(error);
      expect(f.rows).toEqual([{ day: '2027-01-01', name: 'Tết' }]);
      expect(f.audits).toEqual([]);
    });
  });

  it('mọi vai trò xem danh sách', async () => {
    const f = new Fake();
    f.rows = [{ day: d('2027-01-01'), name: 'Tết Dương lịch' }];
    for (const a of [H, M, S])
      expect(
        await f.service().list(a, { from: d('2027-01-01'), to: d('2027-12-31') }),
      ).toHaveLength(1);
  });

  it('Trưởng phòng thêm đợt 30/04–01/05: 2 ngày, 1 dòng audit', async () => {
    const f = new Fake();
    const list = await f
      .service()
      .add(H, { from: d('2027-04-30'), to: d('2027-05-01'), name: 'Lễ' });
    expect(list).toEqual([
      { day: '2027-04-30', name: 'Lễ' },
      { day: '2027-05-01', name: 'Lễ' },
    ]);
    expect(f.audits).toEqual([
      {
        actorId: H.id,
        action: 'holiday.add',
        targetId: null,
        detail: { label: '30/04 → 01/05/2027 · Lễ (2 ngày)' },
      },
    ]);
  });

  it('đợt có một ngày trùng → 409, không thêm ngày nào', async () => {
    const f = new Fake();
    f.rows = [{ day: d('2027-05-01'), name: 'Quốc tế Lao động' }];
    expect(
      await err(f.service().add(H, { from: d('2027-04-29'), to: d('2027-05-02'), name: 'X' })),
    ).toEqual(new ConflictError('Ngày 01/05/2027 đã là ngày nghỉ'));
    expect(f.rows).toHaveLength(1);
    expect(f.audits).toEqual([]);
  });

  it('lỗi 23505 (thêm cùng lúc) cũng thành 409', async () => {
    const f = new Fake();
    const between = f.holidays.between;
    f.holidays.between = async () => [];
    f.rows = [{ day: d('2027-05-01'), name: 'A' }];
    expect(await err(f.service().add(H, { from: d('2027-05-01'), name: 'B' }))).toEqual(
      new ConflictError('Ngày 01/05/2027 đã là ngày nghỉ'),
    );
    f.holidays.between = between;
  });

  it('lỗi 23505 trong đợt nhiều ngày: thông báo nêu đúng ngày đã trùng', async () => {
    const f = new Fake();
    const between = f.holidays.between;
    let first = true;
    // Lần đọc trong transaction chưa thấy (ghi đồng thời); lần đọc lại sau lỗi thấy ngày đã có.
    f.holidays.between = async (a, b) => (first ? ((first = false), []) : between(a, b));
    f.rows = [{ day: d('2027-05-01'), name: 'A' }];
    expect(
      await err(f.service().add(H, { from: d('2027-04-30'), to: d('2027-05-02'), name: 'B' })),
    ).toEqual(new ConflictError('Ngày 01/05/2027 đã là ngày nghỉ'));
  });

  it('bỏ khoảng: ghi audit; khoảng trống → 404', async () => {
    const f = new Fake();
    f.rows = [
      { day: d('2027-02-16'), name: 'Tết' },
      { day: d('2027-02-17'), name: 'Tết' },
    ];
    await f.service().remove(H, { from: d('2027-02-01'), to: d('2027-02-28') });
    expect(f.rows).toEqual([]);
    expect(f.audits).toEqual([
      {
        actorId: H.id,
        action: 'holiday.remove',
        targetId: null,
        detail: { label: '16/02 → 17/02/2027 · Tết (2 ngày)' },
      },
    ]);
    expect(
      await err(f.service().remove(H, { from: d('2027-02-01'), to: d('2027-02-28') })),
    ).toEqual(new NotFoundError('Không có ngày nghỉ trong khoảng này'));
  });
});
