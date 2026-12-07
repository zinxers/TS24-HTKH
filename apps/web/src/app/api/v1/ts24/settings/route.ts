import { getContainer } from '@ts24-htkh/core';
import { handle } from '../../_lib/handle';
import { requireUser } from '../../_lib/require-user';

export const maxDuration = 60;

export function GET(): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    return Response.json({ settings: await getContainer().ts24TemplateService.settings(user) });
  });
}
