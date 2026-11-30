import type { IsoDate, MyKpi } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { overview, trend } from '../team/fixtures.test-utils';
import { dailySeries, deptMonthCards, mineCards, weekCards } from './stats';

const d = (s: string) => s as IsoDate;
const mine = (over: Partial<MyKpi>): MyKpi =>
  ({ lines: [], tongSoLuong: 0, tongTien: 0, byPhanLoai: {}, byDay: [], items: [], ...over }) as MyKpi;
const keys = (cards: { key: string }[]) => cards.map((c) => c.key);

describe('dailySeries', () => {
  it('điền 0 cho ngày không có báo cáo, từ đầu kỳ tới hôm nay', () => {
    expect(dailySeries([{ date: d('2026-11-17'), count: 3 }], d('2026-11-16'), d('2026-11-19'))).toEqual([0, 3, 0, 0]);
  });
});

describe('mineCards', () => {
  it('kỳ chưa có báo cáo: 0, sparkline phẳng, câu phụ báo chưa có', () => {
    const [month, today, money] = mineCards(mine({}), d('2026-11-16'), d('2026-11-28'));
    expect(month!.value).toBe('0');
    expect(month!.sub).toBe('Chưa có báo cáo trong kỳ');
    expect(month!.series!.values).toEqual(Array(13).fill(0));
    expect(month!.series!.label).toBe('Ticket theo ngày từ 16/11');
    expect(today!.value).toBe('0');
    expect(money!.value).toBe('0');
  });

  it('86 ticket trên 13 ngày: trung bình 6,6; tiền có đơn vị đ', () => {
    const byDay = Array.from({ length: 13 }, (_, i) => ({ date: d(`2026-11-${16 + i}`), count: i === 12 ? 2 : 7 }));
    const cards = mineCards(mine({ tongSoLuong: 86, tongTien: 1290000, byDay }), d('2026-11-16'), d('2026-11-28'));
    expect(keys(cards)).toEqual(['mine-month', 'mine-today', 'mine-money']);
    expect(cards[0]!.sub).toBe('Trung bình 6,6/ngày có báo cáo');
    expect(cards[1]!.value).toBe('2');
    expect(cards[2]).toMatchObject({ value: '1.290.000', unit: 'đ' });
  });

  it('trung bình tròn thì bỏ ,0', () => {
    const byDay = [
      { date: d('2026-11-16'), count: 4 },
      { date: d('2026-11-17'), count: 6 },
    ];
    expect(mineCards(mine({ tongSoLuong: 10, byDay }), d('2026-11-16'), d('2026-11-17'))[0]!.sub).toBe('Trung bình 5/ngày có báo cáo');
  });
});

describe('weekCards', () => {
  it('team: ticket và tiền tuần trước, % so với tuần trước nữa', () => {
    const cards = weekCards(trend('week', [10, 20, 23]), 'team');
    expect(keys(cards)).toEqual(['team-week', 'team-money']);
    expect(cards[0]).toMatchObject({ value: '20', delta: { pct: 100, vs: 'tuần trước' }, sub: 'so với tuần trước' });
    // Bỏ tuần đang chạy (23) để sparkline khớp số tuần trước.
    expect(cards[0]!.series).toEqual({ values: [10, 20], label: 'Ticket 11 tuần đã xong' });
    expect(cards[1]).toMatchObject({ value: '20.000', unit: 'đ' });
  });

  it('dept: chỉ thẻ ticket; tuần so sánh có 0 ticket thì không có %', () => {
    const cards = weekCards(trend('week', [0, 5, 1]), 'dept');
    expect(keys(cards)).toEqual(['dept-week']);
    expect(cards[0]!.delta).toBeUndefined();
    expect(cards[0]!.sub).toBe('11 tuần đã xong');
  });
});

describe('deptMonthCards', () => {
  it('ticket, tiền kỳ tháng và nhân sự đã báo cáo', () => {
    const cards = deptMonthCards(overview(), trend('month', [1, 2, 3, 4, 5, 6]));
    expect(keys(cards)).toEqual(['dept-month', 'dept-money', 'dept-people']);
    expect(cards[0]).toMatchObject({ value: '27', series: { values: [1, 2, 3, 4, 5, 6] } });
    expect(cards[1]).toMatchObject({ value: '27.000', unit: 'đ' });
    expect(cards[2]).toMatchObject({ value: '4/8', sub: '4 người chưa có báo cáo', meter: { ratio: 0.5, label: '4 trên 8 người' } });
  });
});
