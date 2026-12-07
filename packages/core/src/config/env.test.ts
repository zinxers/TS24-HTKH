import { describe, expect, it } from 'vitest';
import { getEnv, getStorageEnv, getTs24Env } from './env';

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

describe('getTs24Env', () => {
  const key = Buffer.alloc(32, 1).toString('base64');
  const ok = { TS24_URL: 'https://ts24.example', TS24_DB: 'db', TS24_SESSION_KEY: key };

  it('getEnv không cần biến TS24; getTs24Env trả đủ ba giá trị', () => {
    expect(() => getEnv({ DATABASE_URL: 'postgres://x', SESSION_SECRET: secret })).not.toThrow();
    const env = getTs24Env(ok);
    expect(env.url).toBe('https://ts24.example');
    expect(env.db).toBe('db');
    expect(env.sessionKey.length).toBe(32);
  });

  it('thiếu hoặc sai biến thì báo rõ', () => {
    expect(() => getTs24Env({})).toThrow('Thiếu biến môi trường TS24_URL');
    expect(() => getTs24Env({ ...ok, TS24_URL: 'x' })).toThrow('TS24_URL không phải URL');
    expect(() => getTs24Env({ ...ok, TS24_DB: '' })).toThrow('Thiếu biến môi trường TS24_DB');
    expect(() => getTs24Env({ ...ok, TS24_SESSION_KEY: '' })).toThrow('Thiếu biến môi trường TS24_SESSION_KEY');
    expect(() => getTs24Env({ ...ok, TS24_SESSION_KEY: Buffer.alloc(31).toString('base64') })).toThrow(
      'TS24_SESSION_KEY phải là base64 của 32 byte',
    );
  });
});
