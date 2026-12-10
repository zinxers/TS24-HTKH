import type { Metadata } from 'next';
import { Ts24SettingsScreen } from '../../../../../features/ts24/Ts24SettingsScreen';

export const metadata: Metadata = { title: 'Cấu hình TS24 · TS24-HTKH' };

export default async function Ts24SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  return <Ts24SettingsScreen initialTab={tab === 'email' ? 'email' : 'ticket'} />;
}
