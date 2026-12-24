import {
  addDays,
  holidayDays,
  holidayGroups,
  holidayLabel,
  MAX_RANGE_DAYS,
  type CurrentUser,
  type Holiday,
  type HolidayAdd,
  type HolidayRange,
  type IsoDate,
} from '@ts24-htkh/shared';
import { ConflictError, NotFoundError } from '../../errors';
import type { HolidayStore, UnitOfWork } from '../../unit-of-work';
import { lockActor } from '../auth/lock-actor';
import { HolidayPolicy } from './holiday.policy';

export interface HolidayServiceDeps {
  holidays: HolidayStore;
  uow: UnitOfWork;
}

const vn = (d: IsoDate) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const taken = (d: IsoDate) => new ConflictError(`Ngày ${vn(d)} đã là ngày nghỉ`);
const label = (list: Holiday[]) =>
  holidayGroups(list)
    .map((g) => holidayLabel(g, true))
    .join('; ');

/** Ngày lễ (spec Mốc 10b mục 4–6): mọi người xem, chỉ Trưởng phòng thêm, bỏ. */
export class HolidayService {
  constructor(private readonly deps: HolidayServiceDeps) {}

  async list(actor: CurrentUser, range: HolidayRange): Promise<Holiday[]> {
    HolidayPolicy.assert(actor, 'holiday.view');
    return this.deps.holidays.between(range.from, range.to);
  }

  /** Thêm mọi ngày của đợt; có một ngày đã là lễ thì không thêm ngày nào. Trả danh sách từ `from` tới 400 ngày sau. */
  async add(actor: CurrentUser, input: HolidayAdd): Promise<Holiday[]> {
    HolidayPolicy.assert(actor, 'holiday.edit');
    const days = holidayDays(input.from, input.to);
    await this.deps.uow.transaction(async ({ users, holidays, audit }) => {
      const me = await lockActor(users, actor.id);
      HolidayPolicy.assert(me, 'holiday.edit');
      const [dup] = await holidays.between(days[0]!, days.at(-1)!);
      if (dup) throw taken(dup.day);
      await holidays.insertMany(days, input.name, me.id);
      await audit.record({
        actorId: me.id,
        action: 'holiday.add',
        targetId: null,
        detail: { label: label(days.map((day) => ({ day, name: input.name }))) },
      });
    }).catch(async (e: unknown) => {
      if ((e as { code?: string }).code !== '23505') throw e;
      // Ghi đồng thời: transaction đã rollback, đọc lại để nêu đúng ngày bị trùng.
      const [dup] = await this.deps.holidays.between(days[0]!, days.at(-1)!);
      throw taken(dup?.day ?? days[0]!);
    });
    return this.deps.holidays.between(input.from, addDays(input.from, MAX_RANGE_DAYS - 1));
  }

  /** Bỏ (xóa mềm) mọi ngày lễ trong khoảng. */
  async remove(actor: CurrentUser, range: HolidayRange): Promise<void> {
    HolidayPolicy.assert(actor, 'holiday.edit');
    await this.deps.uow.transaction(async ({ users, holidays, audit }) => {
      const me = await lockActor(users, actor.id);
      HolidayPolicy.assert(me, 'holiday.edit');
      const list = await holidays.between(range.from, range.to);
      if (!list.length) throw new NotFoundError('Không có ngày nghỉ trong khoảng này');
      await holidays.softDeleteDays(
        list.map((h) => h.day),
        me.id,
      );
      await audit.record({
        actorId: me.id,
        action: 'holiday.remove',
        targetId: null,
        detail: { label: label(list) },
      });
    });
  }
}
