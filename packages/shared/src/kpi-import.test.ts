import { describe, expect, it } from 'vitest';
import { KPI_TEMPLATE_EXAMPLE } from './kpi';
import { kpiImportRows, parsePastedTable } from './kpi-import';

describe('parsePastedTable', () => {
  it('tách dòng và bỏ dòng trống cuối', () => {
    expect(parsePastedTable('a\tb\r\nc\td\n\n')).toEqual([['a', 'b'], ['c', 'd']]);
  });
  it('ô trong ngoặc kép giữ tab, xuống dòng và ""', () => {
    expect(parsePastedTable('"x\ty\nz"\t"q""r"')).toEqual([['x\ty\nz', 'q"r']]);
  });
  it('bỏ BOM', () => {
    expect(parsePastedTable('﻿a\tb')).toEqual([['a', 'b']]);
  });
});

describe('kpiImportRows', () => {
  it('nhận cột theo tiêu đề, bỏ cột Team, so không dấu', () => {
    const m = [
      ['Ticket Number', 'Team', 'Kênh - Tình trạng', 'Phân loại Ticket', 'Nội dung hỗ trợ'],
      ['T1', 'TaxOnline', 'chat hoan thanh', 'ho tro su dung', 'nd'],
    ];
    expect(kpiImportRows(m)).toEqual({
      rows: [{ ticket: 'T1', kenh: 'Chat Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng', noiDung: 'nd' }],
      unmatched: 0,
    });
  });
  it('không tiêu đề: theo vị trí 0..3, kênh lạ để trống', () => {
    const r = kpiImportRows([['T2', 'Email', 'Cấu hình phần mềm', 'x']]);
    expect(r.rows).toEqual([{ ticket: 'T2', kenh: '', phanLoai: 'Cấu hình phần mềm', noiDung: 'x' }]);
    expect(r.unmatched).toBe(1);
  });
  it('bỏ dòng trống giữa bảng', () => {
    const r = kpiImportRows([['T1', 'Chat', '', ''], ['', '', '', ''], ['T3', '', '', '']]);
    expect(r.rows.map((x) => x.ticket)).toEqual(['T1', 'T3']);
  });
  it('kênh Zalo không khớp: kenh rỗng, unmatched 1', () => {
    const r = kpiImportRows([['T1', 'Zalo', '', 'nd']]);
    expect(r.rows[0]?.kenh).toBe('');
    expect(r.unmatched).toBe(1);
  });
  it('bỏ dòng ví dụ của file mẫu', () => {
    const e = KPI_TEMPLATE_EXAMPLE;
    const r = kpiImportRows([[e.ticket, e.kenh, e.phanLoai, e.noiDung], ['T5', '', '', '']]);
    expect(r.rows.map((x) => x.ticket)).toEqual(['T5']);
  });
  it('một ô đơn thành một dòng ticket', () => {
    expect(kpiImportRows([['T9']]).rows).toEqual([{ ticket: 'T9', kenh: '', phanLoai: '', noiDung: '' }]);
  });
});
