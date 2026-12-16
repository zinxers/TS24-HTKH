import { REMEMBER_MAX_SECONDS, SESSION_COOKIE } from '@ts24-htkh/core';
import { cookies } from 'next/headers';

// Không ghi nhớ: không Max-Age, cookie theo phiên trình duyệt. Ghi nhớ: Max-Age 30 ngày (ADR-0014). Hạn thật do DB giữ.
const ATTRS = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const;

export async function readSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value || undefined;
}

export async function setSessionCookie(token: string, remember: boolean): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, remember ? { ...ATTRS, maxAge: REMEMBER_MAX_SECONDS } : { ...ATTRS });
}

export async function clearSessionCookie(): Promise<void> {
  // __Host- cần Secure + Path=/ cả khi xóa.
  (await cookies()).set(SESSION_COOKIE, '', { ...ATTRS, maxAge: 0 });
}
