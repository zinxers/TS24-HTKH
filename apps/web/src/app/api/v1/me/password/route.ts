import { getContainer } from '@ts24-htkh/core';
import { changePasswordSchema } from '@ts24-htkh/shared';
import { handle } from '../../_lib/handle';
import { parseVi } from '../../_lib/parse-vi';
import { readJson } from '../../_lib/read-json';
import { requireUser } from '../../_lib/require-user';
import { readSessionToken } from '../../_lib/session-cookie';

/** Tự đổi mật khẩu: route duy nhất dùng được khi còn phải đổi mật khẩu. */
export function PUT(req: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireUser({ allowPasswordChange: true });
    const { current, next } = parseVi(changePasswordSchema, await readJson(req));
    await getContainer().authService.changePassword(user, (await readSessionToken())!, current, next);
    return new Response(null, { status: 204 });
  });
}
