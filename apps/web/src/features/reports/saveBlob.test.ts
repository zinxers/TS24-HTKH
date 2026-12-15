import { describe, expect, it, vi } from 'vitest';

const saveFile = vi.fn();
vi.mock('@ts24-htkh/platform', () => ({ getPlatform: () => ({ saveFile }) }));

import { saveBlob } from './saveBlob';

describe('saveBlob', () => {
  it('chuyển sang platform.saveFile và trả đúng promise đó', () => {
    const p = Promise.resolve();
    saveFile.mockReturnValue(p);
    const b = new Blob(['x']);
    expect(saveBlob(b, 'a.xlsx')).toBe(p);
    expect(saveFile).toHaveBeenCalledWith(b, 'a.xlsx');
  });
});
