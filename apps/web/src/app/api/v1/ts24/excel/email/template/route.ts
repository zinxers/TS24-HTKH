import { getContainer } from '@ts24-htkh/core';
import { handle } from '../../../../_lib/handle';
import { requireUser } from '../../../../_lib/require-user';

/** Tải file mẫu Excel Email thông báo; quyền kiểm ở service. */
export function GET(): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const { fileName, bytes } = await getContainer().ts24TicketService.excelEmailTemplate(user);
    return new Response(bytes as BodyInit, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        'Cache-Control': 'no-store',
      },
    });
  });
}
