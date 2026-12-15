import { getPlatform } from '@ts24-htkh/platform';

/** Lưu blob thành file qua platform (web: thẻ <a download>, Tauri: hộp thoại "Lưu thành…"). */
export function saveBlob(blob: Blob, fileName: string): Promise<void> {
  return getPlatform().saveFile(blob, fileName);
}
