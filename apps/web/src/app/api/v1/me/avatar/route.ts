import { getContainer, ValidationError } from '@ts24-htkh/core';
import { AVATAR_MAX_BYTES } from '@ts24-htkh/shared';
import { handle } from '../../_lib/handle';
import { readBytes } from '../../_lib/read-bytes';
import { requireUser } from '../../_lib/require-user';

/** Đặt ảnh đại diện của chính mình; body là JPEG đã thu nhỏ. */
export function PUT(req: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    if (req.headers.get('content-type') !== 'image/jpeg') throw new ValidationError('Ảnh phải là JPEG');
    const bytes = await readBytes(req, AVATAR_MAX_BYTES);
    return Response.json({ user: await getContainer().avatarService.set(user, bytes) });
  });
}

/** Gỡ ảnh của chính mình; chưa có ảnh thì không làm gì. */
export function DELETE(): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    return Response.json({ user: await getContainer().avatarService.remove(user) });
  });
}
