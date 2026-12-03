// Cập nhật nhân sự cho bản nháp (spec Mốc 10a mục 6): thêm người mới, bỏ người đã khóa/xóa, giữ ô người cũ.
import type { IsoDate } from '../date';
import { orderMembers, placeNewPerson, type ScheduleMember } from './build';
import type { SchedulePerson, SchedulePlan } from './plan';

export function syncSchedulePeople(
  plan: SchedulePlan,
  members: ScheduleMember[],
  holidays: IsoDate[] = [],
): SchedulePlan {
  const old = new Map(plan.people.map((p) => [p.userId, p]));
  const ordered = orderMembers(members, plan);
  const byId = new Map<string, SchedulePerson>();
  for (const m of ordered) {
    const p = old.get(m.userId);
    if (p)
      byId.set(m.userId, {
        userId: m.userId,
        name: m.name,
        role: m.role,
        teamId: m.teamId,
        teamName: m.teamName,
        weeks: p.weeks.map((w) => ({ ...w })),
      });
  }
  for (const m of ordered) {
    if (byId.has(m.userId)) continue;
    const current: SchedulePlan = {
      ...plan,
      people: ordered.flatMap((x) => byId.get(x.userId) ?? []),
    };
    byId.set(m.userId, {
      userId: m.userId,
      name: m.name,
      role: m.role,
      teamId: m.teamId,
      teamName: m.teamName,
      weeks: placeNewPerson(current, m, holidays),
    });
  }
  return {
    month: plan.month,
    weeks: [...plan.weeks],
    people: ordered.map((m) => byId.get(m.userId)!),
  };
}
