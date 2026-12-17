import type { IsoDate, KpiImportRow } from '@ts24-htkh/shared';
import { downloadTemplate, request } from './api-request';

/** Nhóm Excel của `apiClient.kpi`: đọc file .xlsx (body nhị phân), tải file mẫu, xuất KPI cá nhân (`mineFile`) / theo team (`teamFile`). */
export const kpiExcelApi = {
  readExcel: (file: File) =>
    request<{ rows: KpiImportRow[]; unmatched: number }>('/kpi-reports/excel', {
      method: 'POST',
      headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
      body: file,
    }),
  excelTemplate: () => downloadTemplate('/api/v1/kpi-reports/excel/template', 'KPI-mau-bao-cao.xlsx'),
  mineFile: (range: { from: IsoDate; to: IsoDate }) =>
    downloadTemplate(`/api/v1/kpi-reports/mine/file?from=${range.from}&to=${range.to}`, 'KPI-ca-nhan.xlsx'),
  teamFile: (teamId: string, range: { from: IsoDate; to: IsoDate }) =>
    downloadTemplate(`/api/v1/teams/${teamId}/kpi/file?from=${range.from}&to=${range.to}`, 'KPI-team.xlsx'),
};
