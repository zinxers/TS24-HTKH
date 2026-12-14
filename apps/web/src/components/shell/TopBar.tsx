import type { Role } from '@ts24-htkh/shared';
import type { ReactNode } from 'react';
import { ThemeMenu } from '../ThemeMenu';
import { CommandPalette } from './CommandPalette';

interface TopBarProps {
  role: Role | null; // null: chưa tải người dùng, chỉ hiện nút Giao diện
  userMenu?: ReactNode;
}

/** AppBar kính khói (Mốc 13a): lời chào + tài khoản (trái), bảng lệnh Ctrl+K (giữa), giao diện (phải). */
export function TopBar({ role, userMenu }: TopBarProps) {
  return (
    <header className="topbar">
      {role && userMenu}
      {role && <CommandPalette role={role} />}
      <ThemeMenu />
    </header>
  );
}
