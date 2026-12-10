import type { Metadata } from 'next';
import { PageHead } from '../../../../../components/PageHead';

export const metadata: Metadata = { title: 'Email · TS24-HTKH' };

export default function Ts24EmailPage() {
  return <PageHead group="TS24 Helpdesk" title="Email" desc="Đang làm ở mốc 12c" />;
}
