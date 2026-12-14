import type { Metadata } from 'next';
import { Ts24EmailScreen } from '../../../../../features/ts24/email/Ts24EmailScreen';

export const metadata: Metadata = { title: 'Email · TS24-HTKH' };

export default function Ts24EmailPage() {
  return <Ts24EmailScreen />;
}
