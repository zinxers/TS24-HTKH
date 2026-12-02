import { describe, expect, it } from 'vitest';
import { isoDate } from '../date';
import { cellText, isPeak, peakLabel, scheduleDay } from './index';

const d = isoDate;

describe('isPeak', () => {
  it.each(['2026-12-19', '2026-12-21', '2026-12-25', '2026-12-31', '2026-03-15', '2026-03-30'])(
    '%s là cao điểm',
    (s) => {
      expect(isPeak(d(s))).toBe(true);
    },
  );
  it.each(['2026-12-18', '2026-12-22', '2026-12-24', '2026-03-14', '2026-04-15'])(
    '%s không cao điểm',
    (s) => {
      expect(isPeak(d(s))).toBe(false);
    },
  );
  it('quyết toán thuế được ưu tiên khi trùng', () => {
    expect(peakLabel(d('2026-03-20'))).toBe('Quyết toán thuế');
    expect(peakLabel(d('2026-12-20'))).toBe('Cao điểm thuế');
    expect(peakLabel(d('2026-12-26'))).toBe('Cao điểm iBHXH/iXHD');
    expect(peakLabel(d('2026-12-22'))).toBeNull();
  });
});

describe('scheduleDay', () => {
  it('ô Thứ 3 có thể thuộc tháng trước và cao điểm theo ngày của ô', () => {
    expect(scheduleDay(d('2027-01-01'), 0)).toBe('2026-12-29');
    expect(isPeak(scheduleDay(d('2027-01-01'), 0))).toBe(true);
  });
  it('4 là thứ Bảy', () => {
    expect(scheduleDay(d('2026-12-04'), 4)).toBe('2026-12-05');
  });
});

describe('cellText', () => {
  it('hiển thị đúng chữ ô', () => {
    expect(cellText({ sat: true, pm: 1 }, 1)).toBe('OFF CHIỀU');
    expect(cellText({ sat: true, pm: 1 }, 0)).toBe('Làm việc');
    expect(cellText({ sat: true, pm: 1 }, 4)).toBe('Làm việc');
    expect(cellText({ sat: false, pm: null }, 4)).toBe('OFF');
  });
});
