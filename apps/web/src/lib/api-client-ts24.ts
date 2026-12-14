import type {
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
} from '@ts24-htkh/shared';
import { downloadTemplate, postJson, putJson, request } from './api-request';

/** Nhóm `apiClient.ts24`: kết nối TS24, Template, ticket, Excel, email. */
export const ts24Api = {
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
};
