import { beforeEach, expect, it, vi } from 'vitest';

const { save, writeFile } = vi.hoisted(() => ({ save: vi.fn(), writeFile: vi.fn() }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ save }));
vi.mock('@tauri-apps/plugin-fs', () => ({ writeFile }));

import { tauriPlatform } from './tauri';

const blob = () => new Blob([new Uint8Array([1, 2, 3])]);

beforeEach(() => {
  save.mockReset();
  writeFile.mockReset();
});

it('gợi ý đúng tên file có dấu và ghi vào đường dẫn đã chọn', async () => {
  save.mockResolvedValue('C:\\x\\a.xlsx');
  await tauriPlatform.saveFile(blob(), 'Báo cáo tuần 12.xlsx');
  expect(save).toHaveBeenCalledWith({ defaultPath: 'Báo cáo tuần 12.xlsx' });
  expect(writeFile).toHaveBeenCalledWith('C:\\x\\a.xlsx', new Uint8Array([1, 2, 3]));
});

it('Hủy hộp thoại: không ghi, không lỗi', async () => {
  save.mockResolvedValue(null);
  await expect(tauriPlatform.saveFile(blob(), 'a.xlsx')).resolves.toBeUndefined();
  expect(writeFile).not.toHaveBeenCalled();
});

it('lỗi ghi file được ném ra nguyên', async () => {
  save.mockResolvedValue('C:\\x\\a.xlsx');
  writeFile.mockRejectedValue(new Error('EACCES'));
  await expect(tauriPlatform.saveFile(blob(), 'a.xlsx')).rejects.toThrow('EACCES');
});
