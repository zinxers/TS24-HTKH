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
  Ts24CreateEmailInput,
  Ts24CreateTicketInput,
  Ts24EmailExcelRow,
  Ts24EmailTemplate,
  Ts24ExcelRow,
  Ts24LookupItem,
  Ts24Mine,
  Ts24OptionField,
  Ts24Pick,
  Ts24PickField,
  Ts24Settings,
  Ts24Status,
  Ts24TemplateKind,
  Ts24TicketTemplate,
  YearMonth,
} from '@ts24-htkh/shared';

/** Lỗi từ API: code và message lấy nguyên từ JSON `{ error: { code, message } }`. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function throwApiError(res: Response): Promise<never> {
  const body: unknown = await res.json().catch(() => null);
  const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
  throw error?.code && error.message
    ? new ApiError(error.code, res.status, error.message)
    : new ApiError('INTERNAL', res.status, 'Lỗi hệ thống, vui lòng thử lại');
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/v1${path}`, { ...init, credentials: 'same-origin' });
  if (res.status === 204) return undefined as T;
  if (!res.ok) return throwApiError(res);
  return (await res.json().catch(() => null)) as T;
}

const sendJson = (method: 'POST' | 'PATCH' | 'PUT', body: unknown): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});
const postJson = (body: unknown) => sendJson('POST', body);
const patchJson = (body: unknown) => sendJson('PATCH', body);
const putJson = (body: unknown) => sendJson('PUT', body);

/** Khóa mới mỗi lần đổi ảnh nên URL cũ trong cache không bị dùng lại. */
export const avatarUrl = (userId: string, avatarKey: string) => `/api/v1/users/${userId}/avatar?v=${avatarKey}`;

/** Chuỗi %-encode hỏng coi như không có. */
function decodeOrNull(s: string | undefined): string | null {
  try {
    return s === undefined ? null : decodeURIComponent(s);
  } catch {
    return null;
  }
}

/** Tải file mẫu .xlsx; đọc `filename*` (tiếng Việt) trước, rồi `filename`. */
async function downloadTemplate(url: string, fallback: string) {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) return throwApiError(res);
  const cd = res.headers.get('content-disposition') ?? '';
  const star = decodeOrNull(/filename\*=UTF-8''([^;]+)/i.exec(cd)?.[1]);
  const fileName = star || /filename="([^"]+)"/.exec(cd)?.[1] || fallback;
  return { blob: await res.blob(), fileName };
}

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
    /** `rows` là các dòng thô của form; server kiểm từng dòng. */
    submit: (rows: unknown[]) => request<KpiSubmitResult>('/kpi-reports', postJson({ rows })),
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
  ts24: {
    status: async () => (await request<{ status: Ts24Status }>('/ts24/session')).status,
    login: async (password: string) =>
      (await request<{ status: Ts24Status }>('/ts24/session', postJson({ password }))).status,
    logout: () => request<{ ok: true }>('/ts24/session', { method: 'DELETE' }),
    settings: async () => (await request<{ settings: Ts24Settings }>('/ts24/settings')).settings,
    saveTemplate: async (kind: Ts24TemplateKind, data: Ts24TicketTemplate | Ts24EmailTemplate) =>
      (await request<{ template: Ts24TicketTemplate | Ts24EmailTemplate }>(`/ts24/templates/${kind}`, putJson(data)))
        .template,
    search: async (field: Ts24PickField, q: string) =>
      (await request<{ items: Ts24Pick[] }>(`/ts24/search?field=${field}&q=${encodeURIComponent(q)}`)).items,
    lookup: async (msts: string[]) =>
      (await request<{ items: Ts24LookupItem[] }>('/ts24/partners/lookup', postJson({ msts }))).items,
    createTicket: (input: Ts24CreateTicketInput) =>
      request<{ odooId: number; name: string; warning: string; closed: boolean }>('/ts24/tickets', postJson(input)),
    closeTickets: (ids: number[]) =>
      request<{ closed: number[]; names: Record<number, string> }>('/ts24/tickets/close', postJson({ ids })),
    options: (field: Ts24OptionField) =>
      request<{ items: Ts24Pick[]; truncated: boolean }>(`/ts24/options?field=${field}`),
    /** Gửi file .xlsx (body nhị phân) để server đọc và kiểm dòng. */
    excelTicket: async (file: File) =>
      (
        await request<{ rows: Ts24ExcelRow[] }>('/ts24/excel/ticket', {
          method: 'POST',
          headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
          body: file,
        })
      ).rows,
    excelTicketTemplate: () => downloadTemplate('/api/v1/ts24/excel/ticket/template', 'TS24-ticket-mau.xlsx'),
    excelEmail: async (file: File) =>
      (
        await request<{ rows: Ts24EmailExcelRow[] }>('/ts24/excel/email', {
          method: 'POST',
          headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
          body: file,
        })
      ).rows,
    excelEmailTemplate: () => downloadTemplate('/api/v1/ts24/excel/email/template', 'TS24-email-mau.xlsx'),
    sendEmail: (input: Ts24CreateEmailInput) =>
      request<{
        odooId: number;
        name: string;
        warning: string;
        closed: boolean;
        mailed: boolean | null;
        contactCreated: boolean;
      }>('/ts24/emails', postJson(input)),
    mine: (sync: boolean) => request<Ts24Mine>(`/ts24/tickets/mine?sync=${sync ? 1 : 0}`),
    info: async (ref: string) =>
      (
        await request<{ info: Partial<Record<Ts24OptionField, Ts24Pick | null>> }>(
          `/ts24/tickets/info?ref=${encodeURIComponent(ref)}`,
        )
      ).info,
  },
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
