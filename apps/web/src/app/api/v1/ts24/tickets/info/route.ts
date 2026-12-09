import { getContainer } from '@ts24-htkh/core';
import { ts24InfoQuerySchema } from '@ts24-htkh/shared';
import { handle } from '../../../_lib/handle';
import { parseVi } from '../../../_lib/parse-vi';
import { requireUser } from '../../../_lib/require-user';

export const maxDuration = 60;

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const params = new URL(req.url).searchParams;
    const { ref } = parseVi(ts24InfoQuerySchema, { ref: params.get('ref') });
    return Response.json({ info: await getContainer().ts24TicketService.info(user, ref) });
  });
}
