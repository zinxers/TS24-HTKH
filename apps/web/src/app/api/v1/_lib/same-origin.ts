import { ForbiddenError } from '@ts24-htkh/core';

/** Chỉ nhận request do chính trang gửi. Trình duyệt hay WebView cũ không gửi header này thì cho qua. */
export function assertSameOrigin(req: Request): void {
  const site = req.headers.get('sec-fetch-site');
  if (site !== null && site !== 'same-origin' && site !== 'none') throw new ForbiddenError('Yêu cầu không hợp lệ');
}
