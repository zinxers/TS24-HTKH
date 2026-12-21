/** Chia danh sách thành các lượt tối đa `size` phần tử; lượt cuối ngắn hơn. */
export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
