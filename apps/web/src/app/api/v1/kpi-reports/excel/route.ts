import { getContainer } from '@ts24-htkh/core';
import { KPI_EXCEL_MAX_BYTES } from '@ts24-htkh/shared';
import { handle } from '../../_lib/handle';
import { readXlsx } from '../../_lib/read-xlsx';
import { requireUser } from '../../_lib/require-user';

/** Đọc file Excel KPI (body nhị phân .xlsx); trả các dòng để xem lại, chưa lưu gì. */
export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const bytes = await readXlsx(req, KPI_EXCEL_MAX_BYTES);
    return Response.json(await getContainer().kpiReportService.readExcel(user, bytes));
  });
}
