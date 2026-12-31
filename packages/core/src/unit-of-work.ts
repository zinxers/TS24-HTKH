import type {
  AuditLogRepository,
  EvaluationRepository,
  HolidayRepository,
  KpiRateRepository,
  KpiReportRepository,
  KpiTeamRepository,
  ReconcileRepository,
  ReportNoteRepository,
  SessionRepository,
  TeamRepository,
  Ts24SessionRepository,
  Ts24TemplateRepository,
  Ts24TicketRepository,
  UserRepository,
  WorkScheduleRepository,
} from '@ts24-htkh/db';

type Methods<T, K extends keyof T> = { [P in K]: T[P] };

/** Phần của repository mà service dùng; test cài bằng store giả. */
export type UserStore = Methods<
  UserRepository,
  | 'findCredentialsByEmail'
  | 'findByEmail'
  | 'recordFailedLogin'
  | 'clearFailedLoginsUnlessBlocked'
  | 'setPasswordHash'
  | 'findById'
  | 'findByIdForUpdate'
  | 'listActive'
  | 'create'
  | 'update'
  | 'setStatus'
  | 'softDelete'
>;

export type TeamStore = Methods<TeamRepository, 'list'>;

export type AuditStore = Methods<AuditLogRepository, 'record'>;

export type SessionStore = Methods<
  SessionRepository,
  | 'create'
  | 'findActiveWithUser'
  | 'extend'
  | 'deleteByTokenHash'
  | 'deleteByUser'
  | 'deleteOthersByUser'
  | 'deleteExpiredByUser'
>;

export type KpiReportStore = Methods<
  KpiReportRepository,
  'insertMany' | 'summaryByKenh' | 'countByPhanLoai' | 'countByDay' | 'listMine'
>;

export type KpiRateStore = Methods<
  KpiRateRepository,
  'listVersions' | 'findVersion' | 'upsertVersion' | 'todayRates'
>;

export type KpiTeamStore = Methods<
  KpiTeamRepository,
  'teamCells' | 'latestNames' | 'daysByUser' | 'reportDates' | 'teamItems' | 'teamAllItems' | 'countByTeam' | 'trend'
>;

export type ReconcileStore = Methods<ReconcileRepository, 'lines' | 'users'>;

export type ReportNoteStore = Methods<ReportNoteRepository, 'list' | 'latestBefore' | 'findForUpdate' | 'upsert'>;

export type WorkScheduleStore = Methods<
  WorkScheduleRepository,
  'find' | 'latestMonth' | 'lockCreate' | 'insert' | 'saveDraft' | 'publish'
>;

export type EvaluationStore = Methods<
  EvaluationRepository,
  | 'findMonth'
  | 'lockMonth'
  | 'listRows'
  | 'saveRow'
  | 'latestWork'
  | 'setSubmission'
  | 'setApproved'
  | 'bumpMonth'
>;

export type HolidayStore = Methods<HolidayRepository, 'between' | 'insertMany' | 'softDeleteDays'>;

export type Ts24SessionStore = Methods<
  Ts24SessionRepository,
  'get' | 'upsert' | 'touch' | 'deleteByUser' | 'deleteIfMatches'
>;

export type Ts24TemplateStore = Methods<Ts24TemplateRepository, 'list' | 'upsert'>;

export type Ts24TicketStore = Methods<
  Ts24TicketRepository,
  'insert' | 'setNames' | 'ownedOpen' | 'markClosed' | 'listMine' | 'recentEmails'
>;

export interface Repos {
  users: UserStore;
  sessions: SessionStore;
  audit: AuditStore;
  kpiReports: KpiReportStore;
  kpiRates: KpiRateStore;
  reportNotes: ReportNoteStore;
  schedules: WorkScheduleStore;
  holidays: HolidayStore;
  evaluations: EvaluationStore;
  ts24Sessions: Ts24SessionStore;
}

/** Chạy nhiều repository trong một transaction; fn ném lỗi thì rollback. */
export interface UnitOfWork {
  transaction<T>(fn: (repos: Repos) => Promise<T>): Promise<T>;
}
