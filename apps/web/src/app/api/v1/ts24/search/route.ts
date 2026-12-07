import { getContainer } from '@ts24-htkh/core';
import { ts24SearchSchema } from '@ts24-htkh/shared';
import { handle } from '../../_lib/handle';
import { parseVi } from '../../_lib/parse-vi';
import { requireUser } from '../../_lib/require-user';

export const maxDuration = 60;

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const params = new URL(req.url).searchParams;
    const { field, q } = parseVi(ts24SearchSchema, { field: params.get('field'), q: params.get('q') });
    return Response.json({ items: await getContainer().ts24TemplateService.search(user, field, q) });
  });
}
