import type { KpiImportRow } from '@ts24-htkh/shared';
import { downloadTemplate, request } from './api-request';

/** Nhóm Excel của `apiClient.kpi`: đọc file .xlsx (body nhị phân) và tải file mẫu. */
export const kpiExcelApi = {
  readExcel: (file: File) =>
    request<{ rows: KpiImportRow[]; unmatched: number }>('/kpi-reports/excel', {
      method: 'POST',
      headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
      body: file,
    }),
  excelTemplate: () => downloadTemplate('/api/v1/kpi-reports/excel/template', 'KPI-mau-bao-cao.xlsx'),
};
