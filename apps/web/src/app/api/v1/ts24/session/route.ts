import { getContainer } from '@ts24-htkh/core';
import { ts24LoginSchema } from '@ts24-htkh/shared';
import { handle } from '../../_lib/handle';
import { parseVi } from '../../_lib/parse-vi';
import { readJson } from '../../_lib/read-json';
import { requireUser } from '../../_lib/require-user';

export const maxDuration = 60;

export function GET(): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    return Response.json({ status: await getContainer().ts24SessionService.status(user) });
  });
}

export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const { password } = parseVi(ts24LoginSchema, await readJson(req));
    return Response.json({
      status: await getContainer().ts24SessionService.login(user, password),
    });
  });
}

export function DELETE(): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    await getContainer().ts24SessionService.logout(user);
    return Response.json({ ok: true });
  });
}
