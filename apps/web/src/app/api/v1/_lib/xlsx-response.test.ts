// @vitest-environment node
import { expect, it } from 'vitest';
import { xlsxResponse } from './xlsx-response';

const bytes = new Uint8Array([1, 2]);

it('trả file Excel với tên thường và filename*', async () => {
  const res = xlsxResponse({ fileName: 'WR.xlsx', bytes });
  expect(res.headers.get('content-type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(res.headers.get('content-disposition')).toBe(`attachment; filename="WR.xlsx"; filename*=UTF-8''WR.xlsx`);
  expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
});

it('tên có dấu: filename dùng tên ASCII đưa vào', () => {
  expect(xlsxResponse({ fileName: 'Đối soát.xlsx', bytes }, 'doi-soat.xlsx').headers.get('content-disposition')).toBe(
    `attachment; filename="doi-soat.xlsx"; filename*=UTF-8''%C4%90%E1%BB%91i%20so%C3%A1t.xlsx`,
  );
});
