import { getContainer } from '@ts24-htkh/core';
import { holidayAddSchema, holidayRangeSchema } from '@ts24-htkh/shared';
import { handle } from '../_lib/handle';
import { parseVi } from '../_lib/parse-vi';
import { readJson } from '../_lib/read-json';
import { requireUser } from '../_lib/require-user';

const rangeOf = (req: Request) => {
  const q = new URL(req.url).searchParams;
  return parseVi(holidayRangeSchema, { from: q.get('from'), to: q.get('to') });
};

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    return Response.json({
      holidays: await getContainer().holidayService.list(user, rangeOf(req)),
    });
  });
}

export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const input = parseVi(holidayAddSchema, await readJson(req));
    return Response.json({ holidays: await getContainer().holidayService.add(user, input) });
  });
}

export function DELETE(req: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    await getContainer().holidayService.remove(user, rangeOf(req));
    return Response.json({ ok: true });
  });
}
