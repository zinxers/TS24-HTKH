// Kỳ cao điểm theo ngày dương lịch của chính ô (spec Mốc 10a mục 3).
import { type IsoDate, parts } from '../date';

export function peakLabel(d: IsoDate): string | null {
  const { month, day } = parts(d);
  if (month === 3 && day >= 15 && day <= 30) return 'Quyết toán thuế';
  if (day >= 19 && day <= 21) return 'Cao điểm thuế';
  if (day >= 25) return 'Cao điểm iBHXH/iXHD';
  return null;
}

export const isPeak = (d: IsoDate): boolean => peakLabel(d) !== null;
