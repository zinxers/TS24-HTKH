import type { Metadata } from 'next';
import { Ts24SettingsScreen } from '../../../../../features/ts24/Ts24SettingsScreen';

export const metadata: Metadata = { title: 'Cấu hình TS24 · TS24-HTKH' };

export default function Ts24SettingsPage() {
  return <Ts24SettingsScreen />;
}
