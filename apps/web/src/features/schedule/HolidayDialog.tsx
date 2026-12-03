'use client';

import type { HolidayAdd, IsoDate } from '@ts24-htkh/shared';
import { Field, FormDialog } from '../../components/FormDialog';

/** Hộp thêm đợt nghỉ lễ; gửi form chỉ chuyển sang bước xác nhận. Server kiểm lại mọi luật. */
export function HolidayDialog({
  onSubmit,
  ...common
}: {
  error: string | null;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (input: HolidayAdd) => void;
}) {
  return (
    <FormDialog
      title="Thêm ngày nghỉ lễ"
      submitLabel="Thêm"
      hint="Mỗi đợt tối đa 31 ngày. Được nhập ngày đã qua."
      {...common}
      onSubmit={(d) => {
        const to = String(d.get('to') ?? '');
        onSubmit({
          from: String(d.get('from') ?? '') as IsoDate,
          ...(to ? { to: to as IsoDate } : {}),
          name: String(d.get('name') ?? ''),
        });
      }}
    >
      <Field label="Từ ngày">{(id) => <input id={id} name="from" type="date" required />}</Field>
      <Field label="Đến ngày (tùy chọn)">{(id) => <input id={id} name="to" type="date" />}</Field>
      <Field label="Tên ngày nghỉ">
        {(id) => <input id={id} name="name" required maxLength={100} />}
      </Field>
    </FormDialog>
  );
}
