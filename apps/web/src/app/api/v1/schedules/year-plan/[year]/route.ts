import { getContainer } from '@ts24-htkh/core';
import { yearSchema } from '@ts24-htkh/shared';
import { handle } from '../../../_lib/handle';
import { parseVi } from '../../../_lib/parse-vi';
import { requireUser } from '../../../_lib/require-user';

interface Ctx {
  params: Promise<{ year: string }>;
}

/** File "Đăng ký lịch làm việc năm" trình CEO; quyền kiểm ở service. */
export function GET(_req: Request, { params }: Ctx): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const year = parseVi(yearSchema, (await params).year);
    const { fileName, bytes } = await getContainer().scheduleService.yearPlanFile(user, year);
    return new Response(bytes as BodyInit, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        'Cache-Control': 'no-store',
      },
    });
  });
}
