import { ValidationError } from '@ts24-htkh/core';

/** Đọc body nhị phân tối đa `max` byte; vượt thì dừng đọc ngay (không tin Content-Length). */
export async function readBytes(req: Request, max: number): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = req.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new ValidationError('Dữ liệu gửi lên quá lớn');
    }
    chunks.push(value);
  }
  return new Uint8Array(Buffer.concat(chunks));
}
