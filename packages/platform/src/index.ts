import { tauriPlatform } from './tauri';
import type { Platform } from './types';
import { webPlatform } from './web';

export type { Platform };
export { tauriPlatform, webPlatform };

export function getPlatform(): Platform {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
    ? tauriPlatform
    : webPlatform;
}
