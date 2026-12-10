import { getContainer } from '@ts24-htkh/core';
import { ts24OptionsQuerySchema } from '@ts24-htkh/shared';
import { handle } from '../../_lib/handle';
import { parseVi } from '../../_lib/parse-vi';
import { requireUser } from '../../_lib/require-user';

export const maxDuration = 60;

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const params = new URL(req.url).searchParams;
    const { field } = parseVi(ts24OptionsQuerySchema, { field: params.get('field') });
    return Response.json(await getContainer().ts24TemplateService.options(user, field));
  });
}
