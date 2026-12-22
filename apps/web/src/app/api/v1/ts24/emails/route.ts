import { getContainer } from '@ts24-htkh/core';
import { ts24CreateEmailSchema } from '@ts24-htkh/shared';
import { handle } from '../../_lib/handle';
import { parseVi } from '../../_lib/parse-vi';
import { readJson } from '../../_lib/read-json';
import { requireUser } from '../../_lib/require-user';

export const maxDuration = 180; // tối đa 7 lệnh Odoo nối tiếp, mỗi lệnh chờ 30 giây

export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const input = parseVi(ts24CreateEmailSchema, await readJson(req));
    return Response.json(await getContainer().ts24TicketService.createEmail(user, input));
  });
}
