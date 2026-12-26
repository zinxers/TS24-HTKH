import { getContainer } from '@ts24-htkh/core';
import { handle } from '../../../../_lib/handle';
import { requireUser } from '../../../../_lib/require-user';
import { xlsxResponse } from '../../../../_lib/xlsx-response';

/** Tải file mẫu Excel Email thông báo; quyền kiểm ở service. */
export function GET(): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    return xlsxResponse(await getContainer().ts24TicketService.excelEmailTemplate(user));
  });
}
