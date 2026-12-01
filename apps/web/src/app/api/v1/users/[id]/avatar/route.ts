import { getContainer } from '@ts24-htkh/core';
import { accountIdSchema } from '@ts24-htkh/shared';
import { handle } from '../../../_lib/handle';
import { requireUser } from '../../../_lib/require-user';

interface Ctx {
  params: Promise<{ id: string }>;
}

/** Ảnh hiện tại của một người. `?v=` chỉ để trình duyệt không dùng lại cache của ảnh cũ. */
export function GET(_req: Request, { params }: Ctx): Promise<Response> {
  return handle(async () => {
    const user = await requireUser();
    const id = accountIdSchema.parse((await params).id);
    const bytes = await getContainer().avatarService.read(user, id);
    return new Response(bytes as BodyInit, {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  });
}
