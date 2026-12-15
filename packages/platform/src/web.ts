import type { Platform } from './types';

export const webPlatform: Platform = {
  async saveFile(data, fileName) {
    const url = URL.createObjectURL(data);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    // Trình duyệt bắt đầu tải bất đồng bộ: thu hồi URL sau một lúc.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};
