import { describe, expect, it } from 'vitest';
import { greeting } from './greeting';

describe('greeting theo giờ Việt Nam', () => {
  it.each([
    ['2026-12-14T01:00:00Z', 'Chào buổi sáng'], // 08:00
    ['2026-12-13T17:00:00Z', 'Chào buổi sáng'], // 00:00
    ['2026-12-14T04:59:00Z', 'Chào buổi sáng'], // 11:59
    ['2026-12-14T05:00:00Z', 'Chào buổi chiều'], // 12:00
    ['2026-12-14T10:59:00Z', 'Chào buổi chiều'], // 17:59
    ['2026-12-14T11:00:00Z', 'Chào buổi tối'], // 18:00
    ['2026-12-14T16:59:00Z', 'Chào buổi tối'], // 23:59
  ])('%s → %s', (iso, out) => {
    expect(greeting(new Date(iso))).toBe(out);
  });
});
