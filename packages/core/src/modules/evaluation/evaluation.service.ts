import {
  type CurrentUser,
  EMPTY_SCORES,
  type EvaluationSaveInput,
  type EvaluationView,
  isEvaluationMonthOpen,
  toVnDate,
  type YearMonth,
} from '@ts24-htkh/shared';
import { ConflictError, ForbiddenError, ValidationError } from '../../errors';
import type { EvaluationAction } from '../../policies/permissions';
import type { EvaluationStore, Repos, TeamStore, UnitOfWork, UserStore } from '../../unit-of-work';
import { lockActor } from '../auth/lock-actor';
import type { TemplateStore } from '../reports/template-store';
import { buildRoster } from './evaluation-roster';
import { isTeamOpen, type MonthState, toView } from './evaluation-view';
import { EvaluationPolicy, ownScope } from './evaluation.policy';

type EvaluationUserStore = Pick<UserStore, 'listActive'>;

export interface EvaluationServiceDeps {
  users: EvaluationUserStore;
  teams: TeamStore;
  evaluations: EvaluationStore;
  uow: UnitOfWork;
  templates: TemplateStore;
  now?: () => Date;
}

const MSG = {
  notStarted: 'Tháng này chưa bắt đầu',
  conflict: 'Bảng đánh giá vừa được sửa ở nơi khác, tải lại trang',
  sent: 'Bảng đã gửi, chỉ Trưởng phòng sửa được',
  unknown: 'Người này không có trong bảng bạn được chấm',
};

interface WriteContext {
  me: CurrentUser;
  repos: Repos;
  state: MonthState;
}

/** Đánh giá nhân viên hằng tháng (docs/specs/danh-gia-nhan-vien.md). */
export class EvaluationService {
  constructor(private readonly deps: EvaluationServiceDeps) {}

  async get(actor: CurrentUser, month: YearMonth): Promise<EvaluationView> {
    EvaluationPolicy.assert(actor, 'evaluation.view', ownScope(actor));
    this.assertOpen(month);
    return toView(actor, await this.load(this.deps, month));
  }

  /** Lưu các dòng đã sửa. Một dòng lệch version thì cả lần lưu không ghi. */
  async save(actor: CurrentUser, month: YearMonth, input: EvaluationSaveInput): Promise<EvaluationView> {
    return this.write(actor, 'evaluation.score', ownScope(actor), month, async (ctx) => {
      const { me, state } = ctx;
      const { head, teams } = state.roster;
      const headIsSaved = input.rows.some((r) => r.userId === head.userId);
      if (!headIsSaved) await this.convertHead(ctx);
      for (const row of input.rows) {
        if (row.userId === head.userId) {
          EvaluationPolicy.assert(me, 'evaluation.score', 'dept');
          // Điểm Trưởng phòng là trung bình phòng: chỉ nhận phần công việc.
          await this.saveRow(ctx, { ...row, teamId: null, scores: EMPTY_SCORES, surplus: false, excluded: false });
          continue;
        }
        const team = teams.find((t) => t.rows.some((r) => r.userId === row.userId));
        if (!team) throw new ForbiddenError(MSG.unknown);
        EvaluationPolicy.assert(me, 'evaluation.score', team.id);
        if (me.role !== 'head' && !isTeamOpen(state.row, team.id)) throw new ForbiddenError(MSG.sent);
        await this.saveRow(ctx, { ...row, teamId: team.id });
      }
    });
  }

  /**
   * Khuôn chung của mọi thao tác ghi: khóa và đọc lại người thao tác → kiểm quyền lại → khóa dòng tháng →
   * ghi → tăng version tháng một lần → trả bảng mới.
   */
  private async write(
    actor: CurrentUser,
    action: EvaluationAction,
    scope: string,
    month: YearMonth,
    fn: (ctx: WriteContext) => Promise<void>,
  ): Promise<EvaluationView> {
    EvaluationPolicy.assert(actor, action, scope);
    this.assertOpen(month);
    return this.deps.uow.transaction(async (repos) => {
      const me = await lockActor(repos.users, actor.id);
      EvaluationPolicy.assert(me, action, scope);
      await repos.evaluations.lockMonth(month);
      await fn({ me, repos, state: await this.load(repos, month) });
      await repos.evaluations.bumpMonth(month);
      return toView(me, await this.load(repos, month));
    });
  }

  private async load(
    { users, evaluations }: { users: EvaluationUserStore; evaluations: EvaluationStore },
    month: YearMonth,
  ): Promise<MonthState> {
    // Đọc dòng tháng trước các dòng điểm: ai ghi chen giữa thì version cũ đi kèm số mới, Duyệt sẽ báo 409.
    // Đọc ngược lại thì version mới đi kèm số cũ và Trưởng phòng duyệt điều chưa thấy.
    const row = await evaluations.findMonth(month);
    const [people, teams, rows] = await Promise.all([
      users.listActive({}),
      this.deps.teams.list(),
      evaluations.listRows(month),
    ]);
    const hasRow = new Set(rows.map((r) => r.userId));
    const previousWork = await evaluations.latestWork(
      month,
      people.map((p) => p.id).filter((id) => !hasRow.has(id)),
    );
    const closedTeamIds = teams.map((t) => t.id).filter((id) => !isTeamOpen(row, id));
    return { month, row, roster: buildRoster({ users: people, teams, rows, closedTeamIds, previousWork }) };
  }

  private async saveRow(
    { me, repos, state }: WriteContext,
    { version, ...row }: EvaluationSaveInput['rows'][number] & { teamId: string | null },
  ): Promise<void> {
    if (!(await repos.evaluations.saveRow(state.month, row, version, me.id))) throw new ConflictError(MSG.conflict);
  }

  /** Bàn giao giữa tháng: lần Trưởng phòng mới ghi đầu tiên, dòng ở team của họ thành dòng Trưởng phòng. */
  private async convertHead(ctx: WriteContext): Promise<void> {
    const { head, convertHead } = ctx.state.roster;
    if (convertHead && ctx.me.role === 'head') await this.saveRow(ctx, { ...head, teamId: null });
  }

  private assertOpen(month: YearMonth): void {
    const today = toVnDate((this.deps.now ?? (() => new Date()))());
    if (!isEvaluationMonthOpen(month, today)) throw new ValidationError(MSG.notStarted);
  }
}
