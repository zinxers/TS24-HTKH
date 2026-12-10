import type { Metadata } from 'next';
import { PageHead } from '../../../../../components/PageHead';

export const metadata: Metadata = { title: 'Ticket · TS24-HTKH' };

export default function Ts24TicketPage() {
  return <PageHead group="TS24 Helpdesk" title="Ticket" desc="Đang làm ở mốc 12b" />;
}
