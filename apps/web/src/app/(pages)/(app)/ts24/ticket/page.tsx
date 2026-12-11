import type { Metadata } from 'next';
import { Ts24TicketScreen } from '../../../../../features/ts24/excel/Ts24TicketScreen';

export const metadata: Metadata = { title: 'Ticket · TS24-HTKH' };

export default function Ts24TicketPage() {
  return <Ts24TicketScreen />;
}
