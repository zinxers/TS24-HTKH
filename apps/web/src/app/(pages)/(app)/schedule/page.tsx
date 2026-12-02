import type { Metadata } from 'next';
import { ScheduleScreen } from '../../../../features/schedule/ScheduleScreen';

export const metadata: Metadata = { title: 'Lịch làm việc · TS24-HTKH' };

export default function SchedulePage() {
  return <ScheduleScreen />;
}
