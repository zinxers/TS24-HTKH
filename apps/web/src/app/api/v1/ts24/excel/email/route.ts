import { getContainer, ValidationError } from '@ts24-htkh/core';
import { TS24_EXCEL_MAX_BYTES } from '@ts24-htkh/shared';
import { handle } from '../../../_lib/handle';
import { readBytes } from '../../../_lib/read-bytes';
import { requireUser } from '../../../_lib/require-user';

export const maxDuration = 60;

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Đọc file Excel Email thông báo (body nhị phân .xlsx); trả các dòng đã kiểm, chưa tạo gì. */
export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    if (req.headers.get('content-type') !== XLSX) throw new ValidationError('Chỉ nhận file Excel .xlsx');
    const bytes = await readBytes(req, TS24_EXCEL_MAX_BYTES).catch((e: unknown) => {
      throw e instanceof ValidationError ? new ValidationError('File quá lớn (tối đa 4 MB)') : e;
    });
    return Response.json(await getContainer().ts24TicketService.readEmailExcel(user, bytes));
  });
}
