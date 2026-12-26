import { getContainer } from '@ts24-htkh/core';
import { evaluationSubmitSchema, yearMonthSchema } from '@ts24-htkh/shared';
import { handle } from '../../../_lib/handle';
import { parseVi } from '../../../_lib/parse-vi';
import { readJson } from '../../../_lib/read-json';
import { requireUser } from '../../../_lib/require-user';

interface Ctx {
  params: Promise<{ month: string }>;
}

export function POST(req: Request, { params }: Ctx): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const month = parseVi(yearMonthSchema, (await params).month);
    const { teamId } = parseVi(evaluationSubmitSchema, await readJson(req));
    return Response.json({ evaluation: await getContainer().evaluationService.submit(user, month, teamId) });
  });
}
