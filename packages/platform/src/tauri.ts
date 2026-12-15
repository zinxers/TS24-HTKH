import { save } from '@tauri-apps/plugin-dialog';
import { writeFile } from '@tauri-apps/plugin-fs';
import type { Platform } from './types';

export const tauriPlatform: Platform = {
  async saveFile(data, fileName) {
    const path = await save({ defaultPath: fileName });
    if (path === null) return; // người dùng bấm Hủy
    await writeFile(path, new Uint8Array(await data.arrayBuffer()));
  },
};
