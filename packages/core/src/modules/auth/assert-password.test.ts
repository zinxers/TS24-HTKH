import { setPasswordSchema } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../errors';
import { assertPassword } from './assert-password';

describe('assertPassword', () => {
  it('cùng kết quả với schema của API ở mọi biên', () => {
    for (const [n, ok] of [[0, false], [7, false], [8, true], [128, true], [129, false]] as const) {
      const password = 'x'.repeat(n);
      expect(setPasswordSchema.safeParse({ password }).success, `${n}`).toBe(ok);
      if (ok) expect(() => assertPassword(password), `${n}`).not.toThrow();
      else expect(() => assertPassword(password), `${n}`).toThrow(new ValidationError('Mật khẩu phải dài 8 đến 128 ký tự'));
    }
  });
});
