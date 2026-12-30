import { getContainer } from '@ts24-htkh/core';
import { handle } from '../../_lib/handle';
import { assertSameOrigin } from '../../_lib/same-origin';
import { clearSessionCookie, readSessionToken } from '../../_lib/session-cookie';

// Không requireUser(): phiên đã hết vẫn phải xóa được cookie (ADR-0008).
export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(req);
    await getContainer().authService.logout(await readSessionToken());
    await clearSessionCookie();
    return new Response(null, { status: 204 });
  });
}
