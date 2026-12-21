import { KENH, KPI_TEMPLATE_EXAMPLE, PHAN_LOAI } from '@ts24-htkh/shared';
import { buildTableWorkbook, readFirstSheet } from '@ts24-htkh/xlsx-report';
import { describe, expect, it, vi } from 'vitest';
// core không phụ thuộc fflate: bắt đối số buildTableWorkbook để kiểm sheet 2 mà vẫn dựng file thật
vi.mock('@ts24-htkh/xlsx-report', async (orig) => {
  const real = await orig<typeof import('@ts24-htkh/xlsx-report')>();
  return { ...real, buildTableWorkbook: vi.fn(real.buildTableWorkbook) };
});

import { kpiExcelTemplate, kpiReadExcel } from './kpi-excel';

const HEADER = ['Ticket Number', 'Kênh - Tình trạng', 'Phân loại Ticket', 'Nội dung hỗ trợ'];
const file = (rows: string[][]) => buildTableWorkbook([{ name: 'Báo cáo', header: HEADER, rows }]);

describe('kpiReadExcel', () => {
  it('header + 2 dòng → 2 rows', () => {
    const out = kpiReadExcel(file([['T1', 'PI Hoàn Thành', 'Hỗ trợ sử dụng', 'a'], ['T2', 'Zalo', '', 'b']]));
    expect(out.rows).toHaveLength(2);
    expect(out.unmatched).toBe(1);
  });
  it('bytes rác → lỗi đọc file', () => {
    expect(() => kpiReadExcel(new Uint8Array([1, 2, 3]))).toThrow('Không đọc được file Excel, vui lòng dùng file mẫu');
  });
  it('chỉ có header → không có dòng dữ liệu', () => {
    expect(() => kpiReadExcel(file([]))).toThrow('File không có dòng dữ liệu');
  });
  it('501 dòng → quá giới hạn', () => {
    const rows = Array.from({ length: 501 }, (_, i) => [`T${i + 1}`, '', '', '']);
    expect(() => kpiReadExcel(file(rows))).toThrow('Tối đa 500 dòng mỗi file');
  });
  it('500 dòng → đọc được', () => {
    const rows = Array.from({ length: 500 }, (_, i) => [`T${i + 1}`, '', '', '']);
    expect(kpiReadExcel(file(rows)).rows).toHaveLength(500);
  });
});

describe('kpiExcelTemplate', () => {
  const { fileName, bytes } = kpiExcelTemplate();
  it('tên file và đọc lại: dòng ví dụ bị bỏ nên không có dòng dữ liệu', () => {
    expect(fileName).toBe('KPI-mau-bao-cao.xlsx');
    expect(() => kpiReadExcel(bytes)).toThrow('File không có dòng dữ liệu');
  });
  it('dòng ví dụ mang Kênh hợp lệ', () => {
    expect(KENH).toContain(KPI_TEMPLATE_EXAMPLE.kenh);
    expect(PHAN_LOAI).toContain(KPI_TEMPLATE_EXAMPLE.phanLoai);
  });
  it('sheet đầu có header', () => {
    expect(readFirstSheet(bytes)[0]).toEqual(HEADER);
  });
  it('sheet 2 Danh mục chứa đủ KENH và PHAN_LOAI', () => {
    kpiExcelTemplate();
    const sheets = vi.mocked(buildTableWorkbook).mock.calls.at(-1)![0];
    expect(sheets[1]!.name).toBe('Danh mục');
    const cells = sheets[1]!.rows.flat();
    for (const v of [...KENH, ...PHAN_LOAI]) expect(cells).toContain(v);
  });
});
