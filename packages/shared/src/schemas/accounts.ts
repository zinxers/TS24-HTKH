import { z } from 'zod';
import type { Role } from '../auth';

const MSG_CURRENT = 'Mật khẩu hiện tại không đúng';
const MSG_PASSWORD = 'Mật khẩu phải dài 8 đến 128 ký tự';

const fullName = z.string().trim().min(1).max(100);
/** Luật độ dài mật khẩu mới, dùng cho cả schema API lẫn service. */
export const passwordSchema = z.string().min(8, MSG_PASSWORD).max(128, MSG_PASSWORD);
const MSG_EMPLOYEE_CODE = 'Mã NV chỉ gồm chữ, số, dấu gạch ngang, tối đa 20 ký tự';
/** Mã NV dạng chữ để giữ số 0 đầu; ô trống là gỡ mã. */
const employeeCode = z
  .string()
  .trim()
  .regex(/^[0-9A-Za-z-]{0,20}$/, MSG_EMPLOYEE_CODE)
  .transform((v) => v || null)
  .nullable();
const assignableRole = z.enum(['manager', 'staff']);

export const accountCreateSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  fullName,
  role: assignableRole,
  teamId: z.uuid(),
  password: passwordSchema,
});

export const accountUpdateSchema = z
  .object({
    fullName: fullName.optional(),
    role: assignableRole.optional(),
    teamId: z.uuid().optional(),
    employeeCode: employeeCode.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Không có gì để cập nhật' });

export const accountStatusSchema = z.object({ status: z.enum(['active', 'locked']) });

export const setPasswordSchema = z.object({ password: passwordSchema });

/** Tự đổi mật khẩu của mình. */
export const changePasswordSchema = z.object({
  current: z.string().min(1, MSG_CURRENT).max(128, MSG_CURRENT),
  next: passwordSchema,
});

/** Vai trò và team mới của Trưởng phòng hiện tại sau khi bàn giao. */
export const transferHeadSchema = z.object({
  toUserId: z.uuid(),
  newRole: assignableRole,
  newTeamId: z.uuid(),
});

export const profileUpdateSchema = z.object({ fullName });
/** `id` trên đường dẫn `/accounts/[id]`; sai thì 400 thay vì lỗi uuid của Postgres. */
export const accountIdSchema = z.uuid();

export type AccountCreateInput = z.infer<typeof accountCreateSchema>;
export type AccountUpdateInput = z.infer<typeof accountUpdateSchema>;
export type AccountStatusInput = z.infer<typeof accountStatusSchema>;
export type TransferHeadInput = z.infer<typeof transferHeadSchema>;
export type AccountStatus = AccountStatusInput['status'];

/** Tài khoản trả cho giao diện: không có trường mật khẩu. */
export interface AccountView {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  teamId: string | null;
  teamName: string | null;
  status: AccountStatus;
  avatarKey: string | null;
  employeeCode: string | null;
  createdAt: string;
}

export interface Team {
  id: string;
  name: string;
  shortName: string;
}
