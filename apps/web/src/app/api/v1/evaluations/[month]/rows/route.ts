import { getContainer } from '@ts24-htkh/core';
import { evaluationSaveSchema, yearMonthSchema } from '@ts24-htkh/shared';
import { handle } from '../../../_lib/handle';
import { parseVi } from '../../../_lib/parse-vi';
import { readJson } from '../../../_lib/read-json';
import { requireUser } from '../../../_lib/require-user';

interface Ctx {
  params: Promise<{ month: string }>;
}

export function PUT(req: Request, { params }: Ctx): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const month = parseVi(yearMonthSchema, (await params).month);
    const input = parseVi(evaluationSaveSchema, await readJson(req));
    return Response.json({ evaluation: await getContainer().evaluationService.save(user, month, input) });
  });
}
