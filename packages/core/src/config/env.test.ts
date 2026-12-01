import { describe, expect, it } from 'vitest';
import { getEnv, getStorageEnv } from './env';

const secret = 'a'.repeat(32);

it('trả đủ biến', () => {
  expect(getEnv({ DATABASE_URL: 'postgres://x', SESSION_SECRET: secret })).toEqual({
    databaseUrl: 'postgres://x',
    sessionSecret: secret,
  });
});

it('thiếu DATABASE_URL thì báo tên biến', () => {
  expect(() => getEnv({ SESSION_SECRET: secret })).toThrow('Thiếu biến môi trường DATABASE_URL');
});

it('thiếu SESSION_SECRET thì báo tên biến', () => {
  expect(() => getEnv({ DATABASE_URL: 'postgres://x' })).toThrow('Thiếu biến môi trường SESSION_SECRET');
});

it('SESSION_SECRET 31 byte thì lỗi', () => {
  expect(() => getEnv({ DATABASE_URL: 'postgres://x', SESSION_SECRET: 'a'.repeat(31) })).toThrow(
    'SESSION_SECRET phải dài ít nhất 32 byte',
  );
});

describe('getStorageEnv', () => {
  it('getEnv không cần biến Supabase; getStorageEnv trả đủ hai biến', () => {
    expect(() => getEnv({ DATABASE_URL: 'postgres://x', SESSION_SECRET: secret })).not.toThrow();
    expect(getStorageEnv({ SUPABASE_URL: 'http://x', SUPABASE_SERVICE_ROLE_KEY: 'k' })).toEqual({
      url: 'http://x',
      serviceRoleKey: 'k',
    });
  });

  it('thiếu biến thì báo tên biến', () => {
    expect(() => getStorageEnv({})).toThrow('Thiếu biến môi trường SUPABASE_URL');
    expect(() => getStorageEnv({ SUPABASE_URL: 'x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k' })).toThrow('SUPABASE_URL không phải URL');
    expect(() => getStorageEnv({ SUPABASE_URL: 'http://x' })).toThrow('Thiếu biến môi trường SUPABASE_SERVICE_ROLE_KEY');
  });
});
