'use client';

import { useState } from 'react';
import { Field, FormDialog } from '../../components/FormDialog';

export const CHANGE_PASSWORD_CONFIRM = {
  title: 'Đổi mật khẩu?',
  message: 'Các thiết bị khác đang đăng nhập tài khoản này sẽ bị đăng xuất.',
  confirmLabel: 'Đổi mật khẩu',
} as const;

const NEW_PASSWORD = { type: 'password', autoComplete: 'new-password', placeholder: '8 đến 128 ký tự', required: true, minLength: 8, maxLength: 128 } as const;

/** Hộp đổi mật khẩu của chính mình; dùng cho menu tài khoản và lúc bắt đổi sau đăng nhập. */
export function ChangePasswordDialog({
  error,
  onSubmit,
  ...common
}: {
  hint?: string;
  error: string | null;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (current: string, next: string) => void;
}) {
  const [mismatch, setMismatch] = useState(false);
  return (
    <FormDialog
      title="Đổi mật khẩu"
      submitLabel="Đổi mật khẩu"
      {...common}
      error={mismatch ? 'Hai lần nhập mật khẩu không khớp' : error}
      onSubmit={(d) => {
        const differs = d.get('next') !== d.get('again');
        setMismatch(differs);
        if (!differs) onSubmit(String(d.get('current')), String(d.get('next')));
      }}
    >
      <Field label="Mật khẩu hiện tại">
        {(id) => <input id={id} name="current" type="password" autoComplete="current-password" required maxLength={128} />}
      </Field>
      <Field label="Mật khẩu mới">{(id) => <input id={id} name="next" {...NEW_PASSWORD} />}</Field>
      <Field label="Nhập lại mật khẩu mới">{(id) => <input id={id} name="again" {...NEW_PASSWORD} />}</Field>
    </FormDialog>
  );
}
