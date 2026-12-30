import type { TeamRow } from '@ts24-htkh/db';
import {
  type CurrentUser,
  EMPTY_SCORES,
  type EvaluationSaveInput,
  type EvaluationView,
  isEvaluationMonthOpen,
  toVnDate,
  type YearMonth,
} from '@ts24-htkh/shared';
import { evaluationFileName, evaluationWorkbook } from '@ts24-htkh/xlsx-report';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../errors';
import type { EvaluationAction } from '../../policies/permissions';
import type { EvaluationStore, Repos, TeamStore, UnitOfWork, UserStore } from '../../unit-of-work';
import { lockActor } from '../auth/lock-actor';
import type { TemplateStore } from '../reports/template-store';
import { assertApprovable, assertScored, snapshot } from './evaluation-approve';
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
  submitted: 'Team này đã gửi',
  emptyTeam: 'Team này chưa có ai để gửi',
  notCandidate: 'Người này không thêm được vào bảng tháng này',
  notApproved: 'Tháng này chưa được duyệt',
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
    return toView(actor, await this.load(this.deps, month, await this.deps.teams.list()));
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

  /** Quản lý gửi team mình; Trưởng phòng gửi thay được. */
  async submit(actor: CurrentUser, month: YearMonth, teamId: string): Promise<EvaluationView> {
    return this.write(actor, 'evaluation.score', teamId, month, async (ctx) => {
      const { me, repos, state } = ctx;
      const team = state.roster.teams.find((t) => t.id === teamId);
      if (!team?.rows.length) throw new ValidationError(MSG.emptyTeam);
      if (state.row?.submissions[teamId]) throw new ConflictError(MSG.submitted);
      if (me.role !== 'head' && !isTeamOpen(state.row, teamId)) throw new ForbiddenError(MSG.sent);
      assertScored(team.rows);
      await this.convertHead(ctx);
      await repos.evaluations.setSubmission(month, teamId, {
        by: me.id,
        byName: me.fullName,
        at: this.now().toISOString(),
      });
      await repos.audit.record({ actorId: me.id, action: 'evaluation.submit', targetId: null, detail: { month, teamId } });
    });
  }

  /** Trưởng phòng thêm người vào team đã chốt, ví dụ người mới chuyển đến. */
  async addPerson(actor: CurrentUser, month: YearMonth, userId: string): Promise<EvaluationView> {
    return this.write(actor, 'evaluation.score', 'dept', month, async (ctx) => {
      const { me, repos, state } = ctx;
      const person = state.roster.candidates.find((c) => c.userId === userId);
      if (!person) throw new ValidationError(MSG.notCandidate);
      const work = (await repos.evaluations.latestWork(month, [userId])).get(userId) ?? '';
      await this.convertHead(ctx);
      await this.saveRow(ctx, {
        userId,
        teamId: person.teamId,
        scores: EMPTY_SCORES,
        surplus: false,
        excluded: false,
        work,
        version: null,
      });
      await repos.audit.record({ actorId: me.id, action: 'evaluation.add_person', targetId: userId, detail: { month } });
    });
  }

  /** `version` là bản Trưởng phòng đang xem: ai ghi thêm sau đó thì không duyệt. */
  async approve(actor: CurrentUser, month: YearMonth, version: number): Promise<EvaluationView> {
    return this.write(actor, 'evaluation.approve', 'dept', month, async (ctx) => {
      const { me, repos, state } = ctx;
      if ((state.row?.version ?? 0) !== version) throw new ConflictError(MSG.conflict);
      assertApprovable(state);
      const { head } = state.roster;
      if (head.version === null) await this.saveRow(ctx, { ...head, teamId: null });
      await this.convertHead(ctx);
      await repos.evaluations.setApproved(month, snapshot(state), me.id);
      await repos.audit.record({ actorId: me.id, action: 'evaluation.approve', targetId: null, detail: { month } });
    });
  }

  /** File của bản đã duyệt, kể cả khi bảng đang có thay đổi chưa duyệt lại. */
  async file(actor: CurrentUser, month: YearMonth): Promise<{ fileName: string; bytes: Uint8Array }> {
    EvaluationPolicy.assert(actor, 'evaluation.export', 'dept');
    const approved = (await this.deps.evaluations.findMonth(month))?.approved;
    if (!approved) throw new NotFoundError(MSG.notApproved);
    const template = await this.deps.templates.load('danh-gia-nhan-vien');
    return { fileName: evaluationFileName(month), bytes: evaluationWorkbook(template, approved) };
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
    // Đọc ngoài transaction: nếu không, mỗi lần lưu giữ hai kết nối, nhiều lần lưu cùng lúc làm cạn pool.
    const teams = await this.deps.teams.list();
    return this.deps.uow.transaction(async (repos) => {
      const me = await lockActor(repos.users, actor.id);
      EvaluationPolicy.assert(me, action, scope);
      await repos.evaluations.lockMonth(month);
      await fn({ me, repos, state: await this.load(repos, month, teams) });
      await repos.evaluations.bumpMonth(month);
      return toView(me, await this.load(repos, month, teams));
    });
  }

  private async load(
    { users, evaluations }: { users: EvaluationUserStore; evaluations: EvaluationStore },
    month: YearMonth,
    teams: TeamRow[],
  ): Promise<MonthState> {
    // Đọc dòng tháng trước các dòng điểm: ai ghi chen giữa thì version cũ đi kèm số mới, Duyệt sẽ báo 409.
    // Đọc ngược lại thì version mới đi kèm số cũ và Trưởng phòng duyệt điều chưa thấy.
    const row = await evaluations.findMonth(month);
    const [people, rows] = await Promise.all([users.listActive({}), evaluations.listRows(month)]);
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
    if (!isEvaluationMonthOpen(month, toVnDate(this.now()))) throw new ValidationError(MSG.notStarted);
  }

  private now(): Date {
    return (this.deps.now ?? (() => new Date()))();
  }
}
