import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { openSessionId, sealSessionId } from './session-crypto';

describe('session-crypto', () => {
  const key = randomBytes(32);

  it('seal rồi open ra chuỗi gốc', () => {
    expect(openSessionId(key, sealSessionId(key, 'abc123'))).toBe('abc123');
  });

  it('seal hai lần cùng giá trị ra hai chuỗi khác', () => {
    expect(sealSessionId(key, 'abc123')).not.toBe(sealSessionId(key, 'abc123'));
  });

  it('open bằng khóa khác thì ném lỗi', () => {
    expect(() => openSessionId(randomBytes(32), sealSessionId(key, 'abc123'))).toThrow();
  });

  it('sửa một ký tự thì ném lỗi', () => {
    const sealed = sealSessionId(key, 'abc123');
    const i = sealed.length - 6;
    const tampered = sealed.slice(0, i) + (sealed[i] === 'A' ? 'B' : 'A') + sealed.slice(i + 1);
    expect(() => openSessionId(key, tampered)).toThrow();
  });
});
