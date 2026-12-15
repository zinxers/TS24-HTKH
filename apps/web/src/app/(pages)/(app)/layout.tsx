import type { ReactNode } from 'react';
import { AppShell } from '../../../components/shell/AppShell';
import { UserMenu } from '../../../features/profile/UserMenu';
import { Ts24OpenBadge } from '../../../features/ts24/Ts24OpenBadge';

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell userMenu={<UserMenu />} badges={{ '/ts24/close': <Ts24OpenBadge /> }}>
      {children}
    </AppShell>
  );
}
