import { getContainer, ValidationError } from '@ts24-htkh/core';
import { handle } from '../../../_lib/handle';
import { readJson } from '../../../_lib/read-json';
import { requireUser } from '../../../_lib/require-user';

export const maxDuration = 60;

export function PUT(req: Request, ctx: { params: Promise<{ kind: string }> }): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const { kind } = await ctx.params;
    if (kind !== 'ticket' && kind !== 'email') throw new ValidationError('Loại Template không hợp lệ');
    const template = await getContainer().ts24TemplateService.save(user, kind, await readJson(req));
    return Response.json({ template });
  });
}
