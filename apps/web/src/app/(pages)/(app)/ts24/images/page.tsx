import type { Metadata } from 'next';
import { Ts24ImagesScreen } from '../../../../../features/ts24/images/Ts24ImagesScreen';

export const metadata: Metadata = { title: 'Tạo từ ảnh · TS24-HTKH' };

export default function Ts24ImagesPage() {
  return <Ts24ImagesScreen />;
}
