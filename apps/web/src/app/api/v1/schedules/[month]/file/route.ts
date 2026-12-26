import { getContainer } from '@ts24-htkh/core';
import { scheduleFileQuerySchema, yearMonthSchema } from '@ts24-htkh/shared';
import { handle } from '../../../_lib/handle';
import { parseVi } from '../../../_lib/parse-vi';
import { requireUser } from '../../../_lib/require-user';
import { xlsxResponse } from '../../../_lib/xlsx-response';

interface Ctx {
  params: Promise<{ month: string }>;
}

export function GET(req: Request, { params }: Ctx): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const month = parseVi(yearMonthSchema, (await params).month);
    const q = new URL(req.url).searchParams;
    const { version } = parseVi(scheduleFileQuerySchema, {
      version: q.get('version') ?? undefined,
    });
    return xlsxResponse(await getContainer().scheduleService.file(user, month, version));
  });
}
