'use client';

import { useContext, useState } from 'react';
import { avatarUrl } from '../lib/api-client';
import { CurrentUserContext } from '../lib/current-user';

export function initials(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? (words.at(-1)?.[0] ?? '') : '')).toUpperCase();
}

export interface AvatarProps {
  userId: string;
  fullName: string;
  avatarKey: string | null;
  size: 28 | 36 | 40 | 54 | 96;
}

/** Ảnh đại diện trang trí (họ tên luôn hiện bên cạnh). Không có ảnh, đang tải hay tải lỗi: chữ cái đầu. */
export function Avatar({ userId, fullName, avatarKey, size }: AvatarProps) {
  // Nhớ URL đã lỗi chứ không nhớ cờ: khóa mới cho URL mới nên tự thử lại.
  const [failed, setFailed] = useState<string | null>(null);
  // Ảnh của chính mình theo phiên: đổi ảnh xong mọi màn hình thấy ngay, không chờ tải lại dữ liệu.
  // Dữ liệu màn hình không có ảnh (vd đã rời team, server trả null) thì giữ chữ cái đầu.
  const me = useContext(CurrentUserContext)?.me;
  const key = me?.id === userId && avatarKey !== null ? me.avatarKey : avatarKey;
  const url = key ? avatarUrl(userId, key) : null;
  return (
    <span className={`avatar s${size}`} aria-hidden="true">
      {initials(fullName)}
      {url && url !== failed && (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh 256px cần cookie phiên, bộ tối ưu ảnh không gửi cookie
        <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} />
      )}
    </span>
  );
}
