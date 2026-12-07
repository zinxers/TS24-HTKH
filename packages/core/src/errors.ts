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
