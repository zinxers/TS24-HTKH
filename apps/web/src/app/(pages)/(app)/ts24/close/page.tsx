import type { Metadata } from 'next';
import { Ts24CloseScreen } from '../../../../../features/ts24/close/Ts24CloseScreen';

export const metadata: Metadata = { title: 'Đóng ticket · TS24-HTKH' };

export default function Ts24ClosePage() {
  return <Ts24CloseScreen />;
}
