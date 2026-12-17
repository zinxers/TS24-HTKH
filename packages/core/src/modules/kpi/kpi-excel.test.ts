import { KENH, KPI_TEMPLATE_EXAMPLE, PHAN_LOAI } from '@ts24-htkh/shared';
import { buildTableWorkbook, readFirstSheet } from '@ts24-htkh/xlsx-report';
import { describe, expect, it } from 'vitest';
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
  it('201 dòng → quá giới hạn', () => {
    const rows = Array.from({ length: 201 }, (_, i) => [`T${i + 1}`, '', '', '']);
    expect(() => kpiReadExcel(file(rows))).toThrow('Tối đa 200 dòng mỗi file');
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
  it('sheet đầu có header; Danh mục chưa kiểm qua readFirstSheet nên kiểm sheet đầu', () => {
    expect(readFirstSheet(bytes)[0]).toEqual(HEADER);
  });
});
