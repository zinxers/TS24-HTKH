import { passwordSchema } from '@ts24-htkh/shared';
import { ValidationError } from '../../errors';

/** Luật độ dài nằm ở `passwordSchema`; kiểm lại ở service vì lệnh set-password không đi qua API. */
export function assertPassword(password: string): void {
  const result = passwordSchema.safeParse(password);
  if (!result.success) throw new ValidationError(result.error.issues[0]!.message);
}
