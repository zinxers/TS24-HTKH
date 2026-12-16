import 'server-only';

export const PACKAGE_NAME = '@ts24-htkh/core';

export * from './errors';
export { getEnv, type Env } from './config/env';
export { getContainer, type Container } from './container';
export { AuthService, REMEMBER_MAX_SECONDS } from './modules/auth/auth.service';
export { AccountService } from './modules/accounts/account.service';
export { AvatarService } from './modules/avatars/avatar.service';
export { KpiReportService } from './modules/kpi/kpi-report.service';
export { KpiRateService } from './modules/kpi/kpi-rate.service';
export { TeamKpiService } from './modules/kpi/team-kpi.service';
export { ReconcileService } from './modules/reports/reconcile.service';
export { ReportService } from './modules/reports/report.service';
export { ScheduleService, type ScheduleView } from './modules/schedule/schedule.service';
export { HolidayService } from './modules/holidays/holiday.service';
export { Ts24SessionService } from './modules/ts24/ts24-session.service';
export { Ts24TemplateService } from './modules/ts24/ts24-template.service';
export { Ts24TicketService } from './modules/ts24/ts24-ticket.service';
export { Argon2PasswordHasher, type PasswordHasher } from './modules/auth/password-hasher';
export { SESSION_COOKIE, type CurrentUser } from '@ts24-htkh/shared';
