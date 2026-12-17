import { describe, expect, it } from 'vitest';
import { assertAllowedHost } from './guard';

const STAGING = 'db.uakaccibucgboyhbzyzt.supabase.co';
const POOLER = 'aws-1-ap-southeast-1.pooler.supabase.com';

describe('assertAllowedHost', () => {
  it('local trả host:port', () => {
    expect(assertAllowedHost('postgresql://postgres:x@127.0.0.1:54322/postgres')).toBe('127.0.0.1:54322');
  });
  it('host lạ thì từ chối', () => {
    expect(() => assertAllowedHost('postgresql://postgres:x@db.example.com:5432/postgres'))
      .toThrow('MIGRATION_DATABASE_URL không trỏ local hoặc staging: từ chối chạy');
  });
  it('host giả chứa mã staging thì từ chối', () => {
    for (const h of ['uakaccibucgboyhbzyzt.evil.example', 'db.uakaccibucgboyhbzyzt.supabase.co.evil.example', 'aws-0-ap-southeast-1.pooler.supabase.com']) {
      expect(() => assertAllowedHost(`postgresql://postgres.uakaccibucgboyhbzyzt:x@${h}:5432/postgres`))
        .toThrow('MIGRATION_DATABASE_URL không trỏ local hoặc staging: từ chối chạy');
    }
  });
  it('staging qua transaction pooler 6543 thì từ chối', () => {
    expect(() => assertAllowedHost(`postgresql://postgres:x@${STAGING}:6543/postgres`))
      .toThrow('Không chạy qua transaction pooler (6543): dùng cổng session hoặc direct');
  });
  it('staging cổng 5432 được chạy', () => {
    expect(assertAllowedHost(`postgresql://postgres:x@${STAGING}:5432/postgres`)).toBe(`${STAGING}:5432`);
  });
  it('URL hỏng thì báo lỗi không chứa URL hay mật khẩu', () => {
    let err: unknown;
    try { assertAllowedHost('postgresql://postgres:Sup3rSecret@[bad/postgres'); } catch (e) { err = e; }
    expect(err).toBeInstanceOf(Error);
    expect(JSON.stringify(err, Object.getOwnPropertyNames(err))).not.toContain('Sup3rSecret');
    expect((err as Error).message).toBe('MIGRATION_DATABASE_URL không phải URL hợp lệ');
  });
  it('staging qua session pooler 5432 với user postgres.<ref> được chạy', () => {
    expect(assertAllowedHost(`postgresql://postgres.uakaccibucgboyhbzyzt:x@${POOLER}:5432/postgres`)).toBe(`${POOLER}:5432`);
  });
  it('session pooler với user của project khác thì từ chối', () => {
    for (const user of ['postgres', 'postgres.otherref', 'ts24_app.uakaccibucgboyhbzyzt']) {
      expect(() => assertAllowedHost(`postgresql://${user}:x@${POOLER}:5432/postgres`))
        .toThrow('MIGRATION_DATABASE_URL không trỏ local hoặc staging: từ chối chạy');
    }
  });
  it('pooler cổng 6543 (transaction) thì từ chối', () => {
    expect(() => assertAllowedHost(`postgresql://postgres.uakaccibucgboyhbzyzt:x@${POOLER}:6543/postgres`))
      .toThrow('Không chạy qua transaction pooler (6543): dùng cổng session hoặc direct');
  });
  it('URL có query hoặc # thì từ chối (postgres.js tách URL khác WHATWG)', () => {
    for (const url of [
      `postgresql://postgres.uakaccibucgboyhbzyzt:x@${POOLER}:5432/postgres?host=evil.example`,
      `postgresql://postgres.uakaccibucgboyhbzyzt:x@${POOLER}:5432/postgres?port=6543`,
      'postgresql://postgres:x@127.0.0.1:54322/postgres?host=evil.example',
      `postgresql://postgres.uakaccibucgboyhbzyzt:x@${POOLER}#@evil.example:5432/postgres`,
    ]) {
      expect(() => assertAllowedHost(url)).toThrow('MIGRATION_DATABASE_URL không được có tham số (?) hay #: từ chối chạy');
    }
  });
  it('user mã hóa hỏng thì báo lỗi tiếng Việt', () => {
    expect(() => assertAllowedHost(`postgresql://postgres.uakaccibucgboyhbzyzt%zz:x@${POOLER}:5432/postgres`))
      .toThrow('MIGRATION_DATABASE_URL không phải URL hợp lệ');
  });
});
