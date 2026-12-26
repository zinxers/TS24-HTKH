import { describe, expect, it } from 'vitest';
import {
  accountCreateSchema,
  accountStatusSchema,
  accountUpdateSchema,
  changePasswordSchema,
  profileUpdateSchema,
  setPasswordSchema,
  transferHeadSchema,
} from './accounts';

const TEAM = '6f1c2a2e-0b8e-4a37-9d6b-1f0a4f6f2c11';
const create = {
  email: 'a@example.com',
  fullName: 'Nguyễn Văn A',
  role: 'staff',
  teamId: TEAM,
  password: '12345678',
};

describe('accountCreateSchema', () => {
  it('chuẩn hóa email: bỏ khoảng trắng, chữ thường', () => {
    expect(accountCreateSchema.parse({ ...create, email: ' A@Example.com ' }).email).toBe('a@example.com');
  });

  it.each([
    ['mật khẩu 7 ký tự', { password: '1234567' }],
    ['mật khẩu 129 ký tự', { password: 'x'.repeat(129) }],
    ['role head', { role: 'head' }],
    ['họ tên toàn khoảng trắng', { fullName: '   ' }],
    ['email sai định dạng', { email: 'khong-phai-email' }],
    ['teamId không phải uuid', { teamId: 'abc' }],
  ])('từ chối %s', (_name, patch) => {
    expect(accountCreateSchema.safeParse({ ...create, ...patch }).success).toBe(false);
  });

  it('mật khẩu 8 và 128 ký tự đạt', () => {
    expect(accountCreateSchema.safeParse(create).success).toBe(true);
    expect(accountCreateSchema.safeParse({ ...create, password: 'x'.repeat(128) }).success).toBe(true);
  });
});

describe('accountUpdateSchema', () => {
  it('từ chối {} (phải có ít nhất một trường)', () => {
    expect(accountUpdateSchema.safeParse({}).success).toBe(false);
  });

  it('từ chối role head', () => {
    expect(accountUpdateSchema.safeParse({ role: 'head' }).success).toBe(false);
  });

  it('nhận một trường, trim họ tên', () => {
    expect(accountUpdateSchema.parse({ fullName: '  B  ' })).toEqual({ fullName: 'B' });
  });

  it('Mã NV: giữ số 0 đầu, bỏ khoảng trắng hai đầu, rỗng là null', () => {
    expect(accountUpdateSchema.parse({ employeeCode: ' 0417 ' })).toEqual({ employeeCode: '0417' });
    expect(accountUpdateSchema.parse({ employeeCode: '' })).toEqual({ employeeCode: null });
    expect(accountUpdateSchema.parse({ employeeCode: null })).toEqual({ employeeCode: null });
  });

  it.each(['a b', 'x'.repeat(21), 'é'])('Mã NV %s bị từ chối', (employeeCode) => {
    expect(accountUpdateSchema.safeParse({ employeeCode }).error?.issues[0]?.message).toBe(
      'Mã NV chỉ gồm chữ, số, dấu gạch ngang, tối đa 20 ký tự',
    );
  });
});

describe('các schema khác', () => {
  it('status chỉ active | locked', () => {
    expect(accountStatusSchema.safeParse({ status: 'locked' }).success).toBe(true);
    expect(accountStatusSchema.safeParse({ status: 'deleted' }).success).toBe(false);
  });

  it('setPassword 8–128 ký tự', () => {
    expect(setPasswordSchema.safeParse({ password: '1234567' }).success).toBe(false);
    expect(setPasswordSchema.safeParse({ password: '12345678' }).success).toBe(true);
  });

  it('changePassword: mật khẩu mới 8–128 ký tự, mật khẩu hiện tại 1–128 ký tự', () => {
    const ok = { current: 'x', next: '12345678' };
    expect(changePasswordSchema.safeParse(ok).success).toBe(true);
    expect(changePasswordSchema.safeParse({ ...ok, next: '1234567' }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...ok, next: 'x'.repeat(129) }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...ok, current: '' }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...ok, current: 'x'.repeat(129) }).success).toBe(false);
  });

  it('transferHead từ chối newRole head', () => {
    const ok = { toUserId: TEAM, newRole: 'manager', newTeamId: TEAM };
    expect(transferHeadSchema.safeParse(ok).success).toBe(true);
    expect(transferHeadSchema.safeParse({ ...ok, newRole: 'head' }).success).toBe(false);
  });

  it('profileUpdate từ chối họ tên rỗng', () => {
    expect(profileUpdateSchema.safeParse({ fullName: ' ' }).success).toBe(false);
    expect(profileUpdateSchema.parse({ fullName: ' C ' })).toEqual({ fullName: 'C' });
  });
});
