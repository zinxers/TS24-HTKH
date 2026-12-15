// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { getPlatform, tauriPlatform, webPlatform } from './index';

afterEach(() => {
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
});

it('getPlatform trả webPlatform khi không có Tauri', () => {
  expect(getPlatform()).toBe(webPlatform);
});

it('getPlatform trả tauriPlatform khi có __TAURI_INTERNALS__', () => {
  (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
  expect(getPlatform()).toBe(tauriPlatform);
});
