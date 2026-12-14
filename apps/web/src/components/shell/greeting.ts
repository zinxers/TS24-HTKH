const HOUR = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Ho_Chi_Minh' });

/** Lời chào trên AppBar theo giờ Việt Nam: 0–11 sáng, 12–17 chiều, 18–23 tối. */
export function greeting(now: Date): 'Chào buổi sáng' | 'Chào buổi chiều' | 'Chào buổi tối' {
  const h = Number(HOUR.format(now));
  return h < 12 ? 'Chào buổi sáng' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}
