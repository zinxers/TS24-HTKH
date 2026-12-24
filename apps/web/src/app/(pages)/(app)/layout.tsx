import type { ReactNode } from 'react';
import { AppShell } from '../../../components/shell/AppShell';
import { PasswordGate } from '../../../features/auth/PasswordGate';
import { UserMenu } from '../../../features/profile/UserMenu';
import { Ts24OpenBadge } from '../../../features/ts24/Ts24OpenBadge';

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell userMenu={<UserMenu />} passwordGate={<PasswordGate />} badges={{ '/ts24/close': <Ts24OpenBadge /> }}>
      {children}
    </AppShell>
  );
}
