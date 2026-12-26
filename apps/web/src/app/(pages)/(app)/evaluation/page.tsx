import type { Metadata } from 'next';
import { EvaluationScreen } from '../../../../features/evaluation/EvaluationScreen';

export const metadata: Metadata = { title: 'Đánh giá nhân viên · TS24-HTKH' };

export default function EvaluationPage() {
  return <EvaluationScreen />;
}
