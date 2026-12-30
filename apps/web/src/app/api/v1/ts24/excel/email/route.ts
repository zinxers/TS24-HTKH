import { getContainer } from '@ts24-htkh/core';
import { TS24_EXCEL_MAX_BYTES } from '@ts24-htkh/shared';
import { handle } from '../../../_lib/handle';
import { readXlsx } from '../../../_lib/read-xlsx';
import { requireUser } from '../../../_lib/require-user';

export const maxDuration = 60;

/** Đọc file Excel Email thông báo (body nhị phân .xlsx); trả các dòng đã kiểm, chưa tạo gì. */
export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const bytes = await readXlsx(req, TS24_EXCEL_MAX_BYTES);
    return Response.json(await getContainer().ts24TicketService.readEmailExcel(user, bytes));
  });
}
