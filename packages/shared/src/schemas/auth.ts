import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(128),
  remember: z.boolean().default(false),
});

// Đầu vào client: remember không bắt buộc (client cũ không gửi).
export type LoginInput = z.input<typeof loginSchema>;

export const schemas = { login: loginSchema };
