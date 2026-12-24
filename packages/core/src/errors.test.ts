import { expect, it } from 'vitest';
import {
  AppError,
  AuthError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PasswordChangeRequiredError,
  Ts24AuthError,
  Ts24Error,
  Ts24LoginError,
  ValidationError,
} from './errors';

it.each([
  [AuthError, 401, 'AUTH'],
  [ForbiddenError, 403, 'FORBIDDEN'],
  [ValidationError, 400, 'VALIDATION'],
  [NotFoundError, 404, 'NOT_FOUND'],
  [ConflictError, 409, 'CONFLICT'],
  [Ts24LoginError, 400, 'TS24_LOGIN'],
  [Ts24Error, 502, 'TS24'],
] as const)('%o có status %i, code %s', (Cls, status, code) => {
  const err = new Cls('x');
  expect(err).toBeInstanceOf(AppError);
  expect(err.status).toBe(status);
  expect(err.code).toBe(code);
  expect(err.message).toBe('x');
});

it('PasswordChangeRequiredError mã PASSWORD_CHANGE_REQUIRED, 403', () => {
  expect(new PasswordChangeRequiredError()).toMatchObject({
    code: 'PASSWORD_CHANGE_REQUIRED',
    status: 403,
    message: 'Bạn cần đổi mật khẩu trước khi tiếp tục',
  });
});

it('Ts24AuthError mã TS24_AUTH, 401, có thông báo mặc định', () => {
  const err = new Ts24AuthError();
  expect(err).toBeInstanceOf(AppError);
  expect([err.code, err.status]).toEqual(['TS24_AUTH', 401]);
  expect(err.message).toBe('Phiên TS24 đã hết hạn, vui lòng đăng nhập lại');
});
