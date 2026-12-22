/** "2, 4" hoặc "1, …, 10 và 3 dòng khác": danh sách số dòng đủ ngắn để đọc trong một câu. */
export const lineList = (lines: number[]) =>
  lines.slice(0, 10).join(', ') + (lines.length > 10 ? ` và ${lines.length - 10} dòng khác` : '');
