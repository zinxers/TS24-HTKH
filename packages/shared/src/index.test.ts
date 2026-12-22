import { expect, it } from 'vitest';
import * as shared from './index';

it('xuất các hàm kỳ TS24', () => {
  for (const name of ['weekPeriod', 'reportPeriods', 'scheduleWeeks', 'toVnDate', 'isoDate'] as const) {
    expect(typeof shared[name]).toBe('function');
  }
});
