import { ValidationError } from '@ts24-htkh/core';
import { readBytes } from './read-bytes';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Đọc body nhị phân .xlsx tối đa `max` byte; sai loại hoặc quá cỡ → 400. */
export async function readXlsx(req: Request, max: number): Promise<Uint8Array> {
  if (req.headers.get('content-type') !== XLSX) throw new ValidationError('Chỉ nhận file Excel .xlsx');
  return readBytes(req, max).catch((e: unknown) => {
    throw e instanceof ValidationError ? new ValidationError(`File quá lớn (tối đa ${max / 1024 / 1024} MB)`) : e;
  });
}
