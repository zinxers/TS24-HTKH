import { getContainer } from '@ts24-htkh/core';
import { handle } from '../../_lib/handle';
import { requireUser } from '../../_lib/require-user';

/** Thư mục tĩnh `my-week` được Next ưu tiên hơn `[month]`. */
export function GET(): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    return Response.json({ line: await getContainer().scheduleService.myWeek(user) });
  });
}
