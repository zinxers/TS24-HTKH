import { describe, expect, it } from 'vitest';
import { deptStats } from './report-stats';

/** 3 team T1, T2, T3 cùng một ô. */
const three = (key: string, ...v: string[]) => v.map((x, i) => ({ name: `T${i + 1}`, fields: { [key]: x } }));

describe('deptStats: trung bình', () => {
  it.each([
    ['WR', 'mttr', ['0.2h', '0.22h', '0.21h'], '0.21h'],
    ['WR', 'mttr', ['0,2 giờ', '12 phút', '0.2'], '0.2h'],
    ['MR', 'mrMttr', ['1h30', '1 giờ 30 phút', '90p'], '1.5h'],
    ['WR', 'sla', ['98%', '99 %', '99'], '98.67%'],
    ['MR', 'mrSla', ['100%', '100%', '100%'], '100%'],
    ['QR', 'qrRepeat', ['0%', '0', '3%'], '1%'],
    ['WR', 'mttr', ['0.21h', '0.22h', ''], '0.22h'], // 0.215 làm tròn lên
  ] as const)('%s %s %j = %s', (type, key, v, want) => {
    expect(deptStats(type, three(key, ...v)).values[key]).toBe(want);
  });

  it('team trống hoặc không đọc được: tính trên team còn lại và báo tên', () => {
    const r = deptStats('QR', three('qrSla', '98%', '', 'tốt'));
    expect(r.values.qrSla).toBe('98%');
    expect(r.missing).toContainEqual({ label: 'SLA trung bình', teams: ['T2', 'T3'] });
  });

  it.each([
    ['sla', '0.98'], ['sla', '120%'], ['sla', '98/100'], ['sla', '<98%'],
    ['mttr', '2 ngày'], ['mttr', '<0.2h'], ['mttr', '1.234,5h'],
  ])('%s "%s" không đọc được: không có trong values', (key, v) => {
    const r = deptStats('WR', three(key, v, v, v));
    expect(r.values).not.toHaveProperty(key);
    expect(r.missing.some((m) => m.teams.join() === 'T1,T2,T3')).toBe(true);
  });
});

describe('deptStats: ghép dòng', () => {
  it('ô dài: tên team một dòng, nội dung dòng sau, bỏ team trống', () => {
    expect(deptStats('WR', three('vanDe', '- A\n- B', '  ', '- C')).values.vanDe).toBe('T1:\n- A\n- B\nT3:\n- C');
  });

  it('Backlog một dòng, nối bằng "; "', () => {
    expect(deptStats('MR', three('mrBacklog', '5 ticket', '3', '2')).values.mrBacklog).toBe('T1: 5 ticket; T2: 3; T3: 2');
  });

  it('không cắt khi vượt 2.000 ký tự', () => {
    const long = 'a'.repeat(1000);
    expect(deptStats('QR', three('qrXuHuong', long, long, long)).values.qrXuHuong!.length).toBeGreaterThan(3000);
  });

  it('cả 3 team trống: không có trong values, không báo thiếu', () => {
    const r = deptStats('WR', three('ceo', '', '', ''));
    expect(r.values).toEqual({});
    expect(r.missing.map((m) => m.label)).toEqual(['SLA đạt', 'MTTR']);
  });
});

it('chỉ ô mục I: bỏ KPI tháng mục II và chữ riêng của team; YR rỗng', () => {
  const all = { mrSla: '98%', mrKpiSla: '98%', mrKpiRepeat: '3%', mrHeThong: 'x', mrXuHuong: 'tăng' };
  expect(Object.keys(deptStats('MR', [{ name: 'T1', fields: all }]).values)).toEqual(['mrSla', 'mrXuHuong']);
  expect(deptStats('YR', [{ name: 'T1', fields: { yrKeHoach: 'x' } }])).toEqual({ values: {}, missing: [] });
});
