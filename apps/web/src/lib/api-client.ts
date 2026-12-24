import type {
  AccountCreateInput,
  AccountStatus,
  AccountUpdateInput,
  AccountView,
  CurrentUser,
  DeptOverview,
  FollowUp,
  Holiday,
  HolidayAdd,
  HolidayRange,
  IsoDate,
  KpiRange,
  KpiSubmitResult,
  KpiTrend,
  LoginInput,
  MyKpi,
  RateSetInput,
  RateVersion,
  Reconcile,
  ReportNotes,
  ReportNoteSaveInput,
  ReportPreview,
  ReportType,
  SchedulePlan,
  ScheduleView,
  Team,
  TeamKpi,
  TeamMemberKpi,
  TransferHeadInput,
  YearMonth,
} from '@ts24-htkh/shared';
import { decodeOrNull, patchJson, postJson, putJson, request, throwApiError } from './api-request';
import { ts24Api } from './api-client-ts24';
import { kpiExcelApi } from './api-client-kpi';

export { ApiError } from './api-request';

/** Khóa mới mỗi lần đổi ảnh nên URL cũ trong cache không bị dùng lại. */
export const avatarUrl = (userId: string, avatarKey: string) => `/api/v1/users/${userId}/avatar?v=${avatarKey}`;

/** Nơi duy nhất giao diện gọi API. */
const scheduleAction = async (month: YearMonth, action: string, version: number) =>
  (await request<{ schedule: ScheduleView }>(`/schedules/${month}/${action}`, postJson({ version }))).schedule;

export const apiClient = {
  auth: {
    login: async (input: LoginInput) =>
      (await request<{ user: CurrentUser }>('/auth/login', postJson(input))).user,
    logout: () => request<void>('/auth/logout', { method: 'POST' }),
    me: async () => (await request<{ user: CurrentUser }>('/auth/me')).user,
  },
  accounts: {
    list: async () => (await request<{ accounts: AccountView[] }>('/accounts')).accounts,
    create: async (input: AccountCreateInput) =>
      (await request<{ account: AccountView }>('/accounts', postJson(input))).account,
    update: async (id: string, input: AccountUpdateInput) =>
      (await request<{ account: AccountView }>(`/accounts/${id}`, patchJson(input))).account,
    setStatus: async (id: string, status: AccountStatus) =>
      (await request<{ account: AccountView }>(`/accounts/${id}/status`, patchJson({ status }))).account,
    remove: (id: string) => request<void>(`/accounts/${id}`, { method: 'DELETE' }),
    setPassword: (id: string, password: string) =>
      request<void>(`/accounts/${id}/password`, postJson({ password })),
    transferHead: (input: TransferHeadInput) => request<void>('/accounts/transfer-head', postJson(input)),
  },
  teams: {
    list: async () => (await request<{ teams: Team[] }>('/teams')).teams,
  },
  kpi: {
    ...kpiExcelApi,
    /** `rows` là các dòng thô của form; server kiểm từng dòng. `userId` là chủ nháp. */
    submit: (rows: unknown[], userId: string) =>
      request<KpiSubmitResult>('/kpi-reports', postJson({ rows, userId })),
    mine: async (range: { from: IsoDate; to: IsoDate }) =>
      (await request<{ kpi: MyKpi }>(`/kpi-reports/mine?from=${range.from}&to=${range.to}`)).kpi,
    team: async (teamId: string, range: { from: IsoDate; to: IsoDate }) =>
      (await request<{ report: TeamKpi }>(`/teams/${teamId}/kpi?from=${range.from}&to=${range.to}`)).report,
    followUp: async (teamId: string, range: { from: IsoDate; to: IsoDate }) =>
      (await request<{ followUp: FollowUp }>(`/teams/${teamId}/kpi/follow-up?from=${range.from}&to=${range.to}`))
        .followUp,
    member: async (teamId: string, userId: string, range: { from: IsoDate; to: IsoDate }) =>
      (
        await request<{ member: TeamMemberKpi }>(
          `/teams/${teamId}/kpi/members/${userId}?from=${range.from}&to=${range.to}`,
        )
      ).member,
    overview: async (range: { from: IsoDate; to: IsoDate }) =>
      (await request<{ overview: DeptOverview }>(`/kpi-reports/overview?from=${range.from}&to=${range.to}`)).overview,
    trend: async (team: string, unit: 'week' | 'month') =>
      (await request<{ trend: KpiTrend }>(`/kpi-reports/trend?team=${team}&unit=${unit}`)).trend,
    rates: async () => (await request<{ versions: RateVersion[] }>('/kpi-rates')).versions,
    setRates: async (input: RateSetInput) =>
      (await request<{ versions: RateVersion[] }>('/kpi-rates', putJson(input))).versions,
  },
  reports: {
    preview: async (type: ReportType, start: IsoDate) =>
      (await request<{ preview: ReportPreview }>(`/reports/${type}?start=${start}`)).preview,
    saveNotes: async (type: ReportType, input: ReportNoteSaveInput) =>
      (await request<{ notes: ReportNotes }>(`/reports/${type}/notes`, putJson(input))).notes,
    /** Tải .xlsx; lỗi ném ApiError thay vì để trình duyệt lưu JSON lỗi thành file. Tên file lấy từ server. */
    file: async (type: ReportType, start: IsoDate) => {
      const res = await fetch(`/api/v1/reports/${type}/file?start=${start}`, { credentials: 'same-origin' });
      if (!res.ok) return throwApiError(res);
      const fileName = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? `${type}.xlsx`;
      return { blob: await res.blob(), fileName };
    },
    reconcile: async (range: KpiRange) =>
      (await request<{ reconcile: Reconcile }>(`/reports/reconcile?from=${range.from}&to=${range.to}`)).reconcile,
    /** Tải .xlsx đối soát; đọc `filename*` (tiếng Việt) trước, rồi `filename`. */
    reconcileFile: async (range: KpiRange) => {
      const res = await fetch(`/api/v1/reports/reconcile/file?from=${range.from}&to=${range.to}`, {
        credentials: 'same-origin',
      });
      if (!res.ok) return throwApiError(res);
      const cd = res.headers.get('content-disposition') ?? '';
      const star = decodeOrNull(/filename\*=UTF-8''([^;]+)/i.exec(cd)?.[1]);
      const fileName = star || /filename="([^"]+)"/.exec(cd)?.[1] || 'doi-soat.xlsx';
      return { blob: await res.blob(), fileName };
    },
  },
  ts24: ts24Api,
  holidays: {
    list: async (range: HolidayRange) =>
      (await request<{ holidays: Holiday[] }>(`/holidays?from=${range.from}&to=${range.to}`)).holidays,
    add: async (input: HolidayAdd) => (await request<{ holidays: Holiday[] }>('/holidays', postJson(input))).holidays,
    remove: (range: HolidayRange) =>
      request<{ ok: true }>(`/holidays?from=${range.from}&to=${range.to}`, { method: 'DELETE' }),
  },
  schedule: {
    myWeek: async () => (await request<{ line: string | null }>('/schedules/my-week')).line,
    get: async (month: YearMonth) => (await request<{ schedule: ScheduleView }>(`/schedules/${month}`)).schedule,
    create: async (month: YearMonth) =>
      (await request<{ schedule: ScheduleView }>(`/schedules/${month}`, postJson({}))).schedule,
    saveDraft: async (month: YearMonth, plan: SchedulePlan, version: number) =>
      (await request<{ schedule: ScheduleView }>(`/schedules/${month}/draft`, putJson({ plan, version }))).schedule,
    regenerate: (month: YearMonth, version: number) => scheduleAction(month, 'regenerate', version),
    recalculate: async (month: YearMonth, plan: SchedulePlan, version: number) =>
      (await request<{ schedule: ScheduleView }>(`/schedules/${month}/recalculate`, postJson({ plan, version }))).schedule,
    syncPeople: (month: YearMonth, version: number) => scheduleAction(month, 'sync-people', version),
    publish: (month: YearMonth, version: number) => scheduleAction(month, 'publish', version),
    /** Tải .xlsx lịch; đọc `filename*` trước, rồi `filename`. */
    file: async (month: YearMonth, which: 'published' | 'draft') => {
      const res = await fetch(`/api/v1/schedules/${month}/file?version=${which}`, { credentials: 'same-origin' });
      if (!res.ok) return throwApiError(res);
      const cd = res.headers.get('content-disposition') ?? '';
      const star = decodeOrNull(/filename\*=UTF-8''([^;]+)/i.exec(cd)?.[1]);
      const fileName = star || /filename="([^"]+)"/.exec(cd)?.[1] || 'lich-lam-viec.xlsx';
      return { blob: await res.blob(), fileName };
    },
    /** Tải .xlsx kế hoạch năm trình CEO (chỉ Trưởng phòng). */
    yearPlanFile: async (year: number) => {
      const res = await fetch(`/api/v1/schedules/year-plan/${year}`, { credentials: 'same-origin' });
      if (!res.ok) return throwApiError(res);
      const cd = res.headers.get('content-disposition') ?? '';
      const star = decodeOrNull(/filename\*=UTF-8''([^;]+)/i.exec(cd)?.[1]);
      const fileName = star || /filename="([^"]+)"/.exec(cd)?.[1] || 'ke-hoach-nam.xlsx';
      return { blob: await res.blob(), fileName };
    },
  },
  me: {
    updateProfile: async (fullName: string) =>
      (await request<{ user: CurrentUser }>('/me', patchJson({ fullName }))).user,
    changePassword: (current: string, next: string) =>
      request<void>('/me/password', putJson({ current, next })),
    setAvatar: async (blob: Blob) =>
      (
        await request<{ user: CurrentUser }>('/me/avatar', {
          method: 'PUT',
          headers: { 'content-type': 'image/jpeg' },
          body: blob,
        })
      ).user,
    removeAvatar: async () => (await request<{ user: CurrentUser }>('/me/avatar', { method: 'DELETE' })).user,
  },
};
