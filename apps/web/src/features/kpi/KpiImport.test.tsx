import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { saveBlob } from '../reports/saveBlob';
import { KpiImport } from './KpiImport';

vi.mock('../reports/saveBlob', () => ({ saveBlob: vi.fn().mockResolvedValue(undefined) }));

const TSV = 'T1\tEmail Hoàn Thành\tHỗ trợ sử dụng\tnd1\nT2\tEmail Hoàn Thành\tHỗ trợ sử dụng\tnd2';
const ROWS = [
  { ticket: 'T1', kenh: 'Email Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng', noiDung: 'nd1' },
  { ticket: 'T2', kenh: 'Email Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng', noiDung: 'nd2' },
];

function setup(over: { count?: number; busy?: boolean } = {}) {
  const onAdd = vi.fn();
  const onAuthLost = vi.fn();
  render(<KpiImport count={over.count ?? 0} busy={over.busy ?? false} onAdd={onAdd} onAuthLost={onAuthLost} />);
  return { onAdd, onAuthLost };
}

function paste(text = TSV) {
  fireEvent.click(screen.getByRole('button', { name: 'Dán từ Excel' }));
  fireEvent.change(screen.getByLabelText('Dữ liệu dán từ Excel'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Thêm vào bảng' }));
}

function upload(file = new File(['x'], 'ds.xlsx')) {
  fireEvent.change(screen.getByLabelText('Chọn file Excel'), { target: { files: [file] } });
}

beforeEach(() => vi.restoreAllMocks());

describe('KpiImport', () => {
  it('dán 2 dòng vào nháp trống: thêm luôn, không hỏi', () => {
    const { onAdd } = setup();
    paste();
    expect(onAdd).toHaveBeenCalledWith(ROWS, false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Đã thêm 2 dòng từ Excel');
  });

  it('nháp có 3 dòng: hỏi Thêm 2 dòng?, Thay mới hỏi lại rồi thay', async () => {
    const { onAdd } = setup({ count: 3 });
    paste();
    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Thêm 2 dòng?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thay mới' }));
    expect(screen.getByRole('dialog', { name: 'Xóa 3 dòng chưa gửi và thay mới?' })).toBeInTheDocument();
    expect(onAdd).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Thay mới' }));
    expect(onAdd).toHaveBeenCalledWith(ROWS, true);
  });

  it('Cộng dồn thêm vào cuối; Hủy không thêm gì', () => {
    const { onAdd } = setup({ count: 3 });
    paste();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hủy' }));
    expect(onAdd).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Thêm vào bảng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cộng dồn' }));
    expect(onAdd).toHaveBeenCalledWith(ROWS, false);
  });

  it('999 dòng nháp + 2 dòng dán: Cộng dồn báo tối đa 1000, không thêm', () => {
    const { onAdd } = setup({ count: 999 });
    paste();
    fireEvent.click(screen.getByRole('button', { name: 'Cộng dồn' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Bản nháp tối đa 1000 dòng');
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('300 dòng nháp + dán 250: Cộng dồn được', () => {
    const { onAdd } = setup({ count: 300 });
    paste(Array.from({ length: 250 }, (_, i) => `T${i}\tEmail Hoàn Thành\tHỗ trợ sử dụng\tnd${i}`).join('\n'));
    fireEvent.click(screen.getByRole('button', { name: 'Cộng dồn' }));
    expect(onAdd.mock.calls[0]![0]).toHaveLength(250);
    expect(onAdd.mock.calls[0]![1]).toBe(false);
  });

  it('dán 1001 dòng vào nháp trống: báo tối đa 1000', () => {
    const { onAdd } = setup();
    paste(Array.from({ length: 1001 }, (_, i) => `T${i}\tEmail Hoàn Thành\tHỗ trợ sử dụng\tnd${i}`).join('\n'));
    expect(screen.getByRole('alert')).toHaveTextContent('Bản nháp tối đa 1000 dòng');
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('150 dòng nháp + dán 100: Thay mới vẫn được', () => {
    const { onAdd } = setup({ count: 150 });
    paste(Array.from({ length: 100 }, (_, i) => `T${i}\tEmail Hoàn Thành\tHỗ trợ sử dụng\tnd${i}`).join('\n'));
    fireEvent.click(screen.getByRole('button', { name: 'Thay mới' }));
    fireEvent.click(screen.getByRole('button', { name: 'Thay mới' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd.mock.calls[0]![0]).toHaveLength(100);
    expect(onAdd.mock.calls[0]![1]).toBe(true);
  });

  it('upload file lớn sau khi dán thành công: xóa dòng báo cũ', async () => {
    setup();
    paste();
    expect(screen.getByRole('status')).toBeInTheDocument();
    upload(new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'to.xlsx'));
    expect(await screen.findByRole('alert')).toHaveTextContent('File quá lớn');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('dòng kênh/phân loại không khớp được báo', () => {
    setup();
    paste('T1\tZalo\tHỗ trợ sử dụng\tnd');
    expect(screen.getByRole('status')).toHaveTextContent(
      '1 dòng kênh hoặc phân loại không khớp, để trống cho bạn chọn',
    );
  });

  it('upload: cùng luồng, nguồn là tên file', async () => {
    vi.spyOn(apiClient.kpi, 'readExcel').mockResolvedValue({ rows: ROWS as never, unmatched: 0 });
    const { onAdd } = setup();
    upload();
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith(ROWS, false));
    expect(screen.getByRole('status')).toHaveTextContent('Đã thêm 2 dòng từ ds.xlsx');
  });

  it('đang đọc file: nút Upload báo "Đang đọc file…"', async () => {
    let done!: () => void;
    vi.spyOn(apiClient.kpi, 'readExcel').mockReturnValue(new Promise((res) => (done = () => res({ rows: ROWS as never, unmatched: 0 }))));
    setup();
    upload();
    expect(await screen.findByRole('button', { name: 'Đang đọc file…' })).toHaveAttribute('aria-busy', 'true');
    done();
    expect(await screen.findByRole('button', { name: 'Upload file' })).toBeEnabled();
  });

  it('upload lỗi 400 hiện đúng chữ server; 401 gọi onAuthLost', async () => {
    const spy = vi.spyOn(apiClient.kpi, 'readExcel').mockRejectedValueOnce(new ApiError('VALIDATION', 400, 'File không có dòng dữ liệu'));
    const { onAdd, onAuthLost } = setup();
    upload();
    expect(await screen.findByRole('alert')).toHaveTextContent('File không có dòng dữ liệu');
    expect(onAdd).not.toHaveBeenCalled();
    spy.mockRejectedValueOnce(new ApiError('AUTH', 401, 'Hết phiên'));
    upload();
    await waitFor(() => expect(onAuthLost).toHaveBeenCalled());
  });

  it('file quá 4 MB bị chặn trước khi tải lên', async () => {
    const spy = vi.spyOn(apiClient.kpi, 'readExcel');
    setup();
    upload(new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'to.xlsx'));
    expect(await screen.findByRole('alert')).toHaveTextContent('File quá lớn (tối đa 4 MB)');
    expect(spy).not.toHaveBeenCalled();
  });

  it('khóa khi đang gửi: các nút và xác nhận Thay mới bị khóa', () => {
    setup({ busy: true });
    expect(screen.getByRole('button', { name: 'Dán từ Excel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Upload file' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tải file mẫu' })).toBeDisabled();
  });

  it('busy lúc đang hỏi: nút Thay mới và Cộng dồn bị khóa, không xóa nháp', () => {
    const onAdd = vi.fn();
    const props = { count: 3, onAdd, onAuthLost: vi.fn() };
    const { rerender } = render(<KpiImport {...props} busy={false} />);
    paste();
    rerender(<KpiImport {...props} busy />);
    const alt = screen.getByRole('button', { name: 'Thay mới' });
    expect(alt).toBeDisabled();
    fireEvent.click(alt);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('Tải file mẫu lưu file', async () => {
    const blob = new Blob(['x']);
    vi.spyOn(apiClient.kpi, 'excelTemplate').mockResolvedValue({ blob, fileName: 'KPI-mau-bao-cao.xlsx' });

    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Tải file mẫu' }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(blob, 'KPI-mau-bao-cao.xlsx'));
  });
});
