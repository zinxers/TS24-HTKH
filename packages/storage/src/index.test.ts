import { expect, it } from 'vitest';
import * as storage from './index';

it('xuất StorageError và SupabaseFileStorage', () => {
  expect(Object.keys(storage).sort()).toEqual(['StorageError', 'SupabaseFileStorage']);
});
