import { TS24_CREATE_UNSURE_MSG } from '@ts24-htkh/shared';

export class AppError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class AuthError extends AppError {
  constructor(message: string) {
    super('AUTH', 401, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string) {
    super('FORBIDDEN', 403, message);
  }
}

/** Mật khẩu do người khác đặt: chỉ route đổi mật khẩu dùng được tới khi đổi xong. */
export class PasswordChangeRequiredError extends AppError {
  constructor() {
    super('PASSWORD_CHANGE_REQUIRED', 403, 'Bạn cần đổi mật khẩu trước khi tiếp tục');
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super('VALIDATION', 400, message);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super('NOT_FOUND', 404, message);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super('CONFLICT', 409, message);
  }
}

export class Ts24AuthError extends AppError {
  constructor(message = 'Phiên TS24 đã hết hạn, vui lòng đăng nhập lại') {
    super('TS24_AUTH', 401, message);
  }
}

export class Ts24LoginError extends AppError {
  constructor(message: string) {
    super('TS24_LOGIN', 400, message);
  }
}

export class Ts24Error extends AppError {
  constructor(message: string) {
    super('TS24', 502, message);
  }
}

/** Lỗi mạng/timeout: request có thể đã tới Odoo. Cùng mã TS24 để route cũ không đổi. */
export class Ts24ConnError extends Ts24Error {}

/** Lỗi kết nối đúng lúc tạo ticket: không biết ticket đã có chưa, không bao giờ gửi lại. */
export class Ts24UnknownError extends AppError {
  constructor(message = TS24_CREATE_UNSURE_MSG) {
    super('TS24_UNKNOWN', 502, message);
  }
}
