import type { Metadata } from 'next';
import { PageHead } from '../../../../../components/PageHead';

export const metadata: Metadata = { title: 'Đóng ticket · TS24-HTKH' };

export default function Ts24ClosePage() {
  return <PageHead group="TS24 Helpdesk" title="Đóng ticket" desc="Màn hình Đóng ticket sẽ có ở bước sau của mốc 12a." />;
}
