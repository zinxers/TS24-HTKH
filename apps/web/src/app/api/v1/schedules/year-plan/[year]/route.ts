import { getContainer } from '@ts24-htkh/core';
import { yearSchema } from '@ts24-htkh/shared';
import { handle } from '../../../_lib/handle';
import { parseVi } from '../../../_lib/parse-vi';
import { requireUser } from '../../../_lib/require-user';
import { xlsxResponse } from '../../../_lib/xlsx-response';

interface Ctx {
  params: Promise<{ year: string }>;
}

/** File "Đăng ký lịch làm việc năm" trình CEO; quyền kiểm ở service. */
export function GET(_req: Request, { params }: Ctx): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const year = parseVi(yearSchema, (await params).year);
    return xlsxResponse(await getContainer().scheduleService.yearPlanFile(user, year));
  });
}
