import { getContainer, ValidationError } from '@ts24-htkh/core';
import { schemas } from '@ts24-htkh/shared';
import { handle } from '../../_lib/handle';
import { assertSameOrigin } from '../../_lib/same-origin';
import { setSessionCookie } from '../../_lib/session-cookie';

// Route public duy nhất.
export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(req);
    if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
      throw new ValidationError('Dữ liệu không hợp lệ');
    }
    const body: unknown = await req.json().catch(() => {
      throw new ValidationError('Dữ liệu không hợp lệ');
    });
    const { email, password, remember } = schemas.login.parse(body);
    const { token, user } = await getContainer().authService.login(email, password, remember);
    await setSessionCookie(token, remember);
    return Response.json({ user });
  });
}
