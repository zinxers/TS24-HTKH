import type { WorkScheduleRow } from '@ts24-htkh/db';
import {
  buildSchedulePlan,
  myWeekFriday,
  myWeekLine,
  recalcFromFirstWeek,
  scheduleMonthOf,
  toVnDate,
  scheduleMonthShift,
  syncSchedulePeople,
  yearPlanRange,
  yearPlanRows,
  type CurrentUser,
  type SchedulePlan,
  type ScheduleStatus,
  type ScheduleView,
  type YearMonth,
} from '@ts24-htkh/shared';
import {
  scheduleFileName,
  scheduleWorkbook,
  yearPlanFileName,
  yearPlanWorkbook,
} from '@ts24-htkh/xlsx-report';
import { isDeepStrictEqual } from 'node:util';
import { ConflictError, NotFoundError, ValidationError } from '../../errors';
import { canSchedule } from '../../policies/permissions';
import type {
  HolidayStore,
  TeamStore,
  UnitOfWork,
  UserStore,
  WorkScheduleStore,
} from '../../unit-of-work';
import { lockActor } from '../auth/lock-actor';
import type { TemplateStore } from '../reports/template-store';
import { scheduleFileData } from './schedule-file';
import { monthHolidayDays, monthHolidays, scheduleMembers } from './schedule-inputs';
import { SchedulePolicy } from './schedule.policy';

export type ScheduleUserStore = Pick<UserStore, 'listActive'>;

export interface ScheduleServiceDeps {
  users: ScheduleUserStore;
  teams: TeamStore;
  schedules: WorkScheduleStore;
  uow: UnitOfWork;
  templates: TemplateStore;
  holidays: HolidayStore;
  now?: () => Date;
}

export type { ScheduleView };

const MSG = {
  exists: 'Tháng này đã có lịch',
  prevMissing: 'Phải tạo lịch tháng liền trước trước',
  notFound: 'Tháng này chưa có lịch',
  conflict: 'Lịch vừa được sửa ở nơi khác, tải lại trang',
  mismatch: 'Danh sách người hoặc tuần không khớp bản nháp, tải lại trang',
};

function statusOf(row: WorkScheduleRow | null): ScheduleStatus {
  if (!row) return 'none';
  if (!row.published) return 'draft';
  return isDeepStrictEqual(row.draft, row.published) ? 'published' : 'changed';
}

const sameIds = (a: SchedulePlan, b: SchedulePlan): boolean => {
  const ids = (p: SchedulePlan) => p.people.map((x) => x.userId).sort();
  return isDeepStrictEqual(ids(a), ids(b));
};

/** Kiểm plan khớp nháp đã lưu; chỉ nhận ô từ client, họ tên, vai trò, team giữ theo nháp. */
function mergeCells(row: WorkScheduleRow, month: YearMonth, plan: SchedulePlan): SchedulePlan {
  if (
    plan.month !== month ||
    !isDeepStrictEqual(plan.weeks, row.draft.weeks) ||
    !sameIds(plan, row.draft)
  ) {
    throw new ValidationError(MSG.mismatch);
  }
  const weeks = new Map(plan.people.map((p) => [p.userId, p.weeks]));
  return { ...row.draft, people: row.draft.people.map((p) => ({ ...p, weeks: weeks.get(p.userId)! })) };
}

/** Lịch làm việc tháng (spec Mốc 10a): tạo, sửa nháp, tạo lại, cập nhật nhân sự, công bố. */
export class ScheduleService {
  constructor(private readonly deps: ScheduleServiceDeps) {}

  async get(actor: CurrentUser, month: YearMonth): Promise<ScheduleView> {
    SchedulePolicy.assert(actor, 'schedule.view');
    const row = await this.deps.schedules.find(month);
    const view = await this.view(actor, month, row);
    if (row || !canSchedule(actor, 'schedule.edit')) return view;
    return { ...view, firstMonth: (await this.deps.schedules.latestMonth()) === null };
  }

  async create(actor: CurrentUser, month: YearMonth): Promise<ScheduleView> {
    SchedulePolicy.assert(actor, 'schedule.edit');
    const [members, holidays] = await Promise.all([scheduleMembers(this.deps.users, this.deps.teams), monthHolidayDays(this.deps.holidays, month)]);
    const { me, row } = await this.deps.uow.transaction(async ({ users, schedules, audit }) => {
      const me = await lockActor(users, actor.id);
      SchedulePolicy.assert(me, 'schedule.edit');
      await schedules.lockCreate();
      if (await schedules.find(month)) throw new ConflictError(MSG.exists);
      const prevMonth = scheduleMonthShift(month, -1);
      const prev = await schedules.find(prevMonth);
      if (!prev && (await schedules.latestMonth()) !== null)
        throw new ValidationError(MSG.prevMissing);
      const draft = buildSchedulePlan(month, members, prev?.draft ?? null, holidays);
      const created = await schedules.insert(month, draft, me.id).catch((e: unknown) => {
        if ((e as { code?: string }).code === '23505') throw new ConflictError(MSG.exists);
        throw e;
      });
      await audit.record({
        actorId: me.id,
        action: 'schedule.create',
        targetId: null,
        detail: { month },
      });
      return { me, row: created };
    });
    return this.view(me, month, row);
  }

  async saveDraft(
    actor: CurrentUser,
    month: YearMonth,
    plan: SchedulePlan,
    version: number,
  ): Promise<ScheduleView> {
    SchedulePolicy.assert(actor, 'schedule.edit');
    const row = await this.current(month, version);
    return this.save(actor, month, mergeCells(row, month, plan), version);
  }

  /** Giữ tuần 1 client gửi (kể cả chưa lưu), xếp lại tuần 2 trở đi theo luật. */
  async recalculate(
    actor: CurrentUser,
    month: YearMonth,
    plan: SchedulePlan,
    version: number,
  ): Promise<ScheduleView> {
    SchedulePolicy.assert(actor, 'schedule.edit');
    const row = await this.current(month, version);
    const merged = mergeCells(row, month, plan);
    const [holidays, prev] = await Promise.all([
      monthHolidayDays(this.deps.holidays, month),
      this.deps.schedules.find(scheduleMonthShift(month, -1)),
    ]);
    return this.save(actor, month, recalcFromFirstWeek(merged, holidays, prev?.draft ?? null), version);
  }

  async regenerate(actor: CurrentUser, month: YearMonth, version: number): Promise<ScheduleView> {
    SchedulePolicy.assert(actor, 'schedule.edit');
    await this.current(month, version);
    const prev = await this.deps.schedules.find(scheduleMonthShift(month, -1));
    return this.save(
      actor,
      month,
      buildSchedulePlan(
        month,
        await scheduleMembers(this.deps.users, this.deps.teams),
        prev?.draft ?? null,
        await monthHolidayDays(this.deps.holidays, month),
      ),
      version,
    );
  }

  async syncPeople(actor: CurrentUser, month: YearMonth, version: number): Promise<ScheduleView> {
    SchedulePolicy.assert(actor, 'schedule.edit');
    const row = await this.current(month, version);
    return this.save(
      actor,
      month,
      syncSchedulePeople(row.draft, await scheduleMembers(this.deps.users, this.deps.teams), await monthHolidayDays(this.deps.holidays, month)),
      version,
    );
  }

  async publish(actor: CurrentUser, month: YearMonth, version: number): Promise<ScheduleView> {
    SchedulePolicy.assert(actor, 'schedule.edit');
    await this.current(month, version);
    const { me, row } = await this.deps.uow.transaction(async ({ users, schedules, audit }) => {
      const me = await lockActor(users, actor.id);
      SchedulePolicy.assert(me, 'schedule.edit');
      const saved = await schedules.publish(month, me.id, version);
      if (!saved) throw new ConflictError(MSG.conflict);
      await audit.record({
        actorId: me.id,
        action: 'schedule.publish',
        targetId: null,
        detail: { month },
      });
      return { me, row: saved };
    });
    return this.view(me, month, row);
  }

  /** File Excel 2 sheet; bản nháp chỉ Trưởng phòng tải được. */
  async file(
    actor: CurrentUser,
    month: YearMonth,
    which: 'published' | 'draft',
  ): Promise<{ fileName: string; bytes: Uint8Array }> {
    SchedulePolicy.assert(actor, which === 'draft' ? 'schedule.view_draft' : 'schedule.view');
    const row = await this.deps.schedules.find(month);
    const plan = which === 'draft' ? row?.draft : row?.published;
    if (!plan) throw new NotFoundError(MSG.notFound);
    const [prev, teams, template, holidays] = await Promise.all([
      this.deps.schedules.find(scheduleMonthShift(month, -1)),
      this.deps.teams.list(),
      this.deps.templates.load('lich-lam-viec'),
      monthHolidays(this.deps.holidays, month),
    ]);
    // Cột T7 tháng trước của bản công bố theo bản công bố tháng trước; chưa công bố thì chỉ người xem được nháp mới có.
    const prevDraft = canSchedule(actor, 'schedule.view_draft') ? prev?.draft : null;
    const shownPrev = which === 'draft' ? prevDraft : (prev?.published ?? prevDraft);
    const data = scheduleFileData(plan, shownPrev ?? null, teams, holidays);
    const bytes = scheduleWorkbook(template, data);
    return { fileName: scheduleFileName(month), bytes };
  }

  /** File "Đăng ký lịch làm việc năm" trình CEO; chỉ Trưởng phòng. Không lưu gì. */
  async yearPlanFile(actor: CurrentUser, year: number): Promise<{ fileName: string; bytes: Uint8Array }> {
    SchedulePolicy.assert(actor, 'schedule.edit');
    const range = yearPlanRange(year);
    const [template, holidays] = await Promise.all([
      this.deps.templates.load('ke-hoach-nam'),
      this.deps.holidays.between(range.from, range.to),
    ]);
    return { fileName: yearPlanFileName(year), bytes: yearPlanWorkbook(template, year, yearPlanRows(year, holidays)) };
  }

  /** Câu lịch tuần này của chính mình, theo bản công bố; null khi chưa có. */
  async myWeek(actor: CurrentUser): Promise<string | null> {
    SchedulePolicy.assert(actor, 'schedule.view');
    const today = toVnDate((this.deps.now ?? (() => new Date()))());
    const month = scheduleMonthOf(myWeekFriday(today));
    const row = await this.deps.schedules.find(month);
    if (!row?.published) return null;
    return myWeekLine(row.published, actor.id, today, await monthHolidays(this.deps.holidays, month));
  }

  /** Dòng hiện tại; báo xung đột sớm khi version đã cũ. */
  private async current(month: YearMonth, version: number): Promise<WorkScheduleRow> {
    const row = await this.deps.schedules.find(month);
    if (!row) throw new NotFoundError(MSG.notFound);
    if (row.version !== version) throw new ConflictError(MSG.conflict);
    return row;
  }

  private async save(
    actor: CurrentUser,
    month: YearMonth,
    plan: SchedulePlan,
    version: number,
  ): Promise<ScheduleView> {
    const { me, row } = await this.deps.uow.transaction(async ({ users, schedules }) => {
      const me = await lockActor(users, actor.id);
      SchedulePolicy.assert(me, 'schedule.edit');
      const saved = await schedules.saveDraft(month, plan, me.id, version);
      if (!saved) throw new ConflictError(MSG.conflict);
      return { me, row: saved };
    });
    return this.view(me, month, row);
  }

  private async view(
    actor: CurrentUser,
    month: YearMonth,
    row: WorkScheduleRow | null,
  ): Promise<ScheduleView> {
    const seesDraft = canSchedule(actor, 'schedule.view_draft');
    const base: ScheduleView = {
      month,
      // Không có quyền xem nháp: không cho biết có nháp (draft → none, changed → published).
      status: seesDraft ? statusOf(row) : row?.published ? 'published' : 'none',
      published: row?.published ?? null,
      publishedAt: row?.publishedAt ?? null,
      publishedByName: row?.publishedByName ?? null,
      holidays: await monthHolidays(this.deps.holidays, month),
    };
    if (!row || !seesDraft) return base;
    const hasPrev = (await this.deps.schedules.find(scheduleMonthShift(month, -1))) !== null;
    return { ...base, draft: row.draft, version: row.version, hasPrev };
  }
}
