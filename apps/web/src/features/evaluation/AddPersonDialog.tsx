'use client';

import type { EvaluationView } from '@ts24-htkh/shared';
import { Field, FormDialog } from '../../components/FormDialog';

type Candidate = EvaluationView['candidates'][number];

/** Chọn người thêm vào bảng của team đã gửi; ghi ở bước xác nhận sau đó. */
export function AddPersonDialog({ candidates, onPick, onClose }: { candidates: Candidate[]; onPick: (c: Candidate) => void; onClose: () => void }) {
  return (
    <FormDialog
      title="Thêm người vào bảng"
      submitLabel="Tiếp tục"
      hint="Người được thêm vào team hiện tại của mình và phải đủ điểm mới duyệt được."
      onCancel={onClose}
      onSubmit={(data) => onPick(candidates.find((c) => c.userId === data.get('userId'))!)}
    >
      <Field label="Người thêm">
        {(id) => (
          <select id={id} name="userId">
            {candidates.map((c) => (
              <option key={c.userId} value={c.userId}>
                {c.fullName} ({c.teamName})
              </option>
            ))}
          </select>
        )}
      </Field>
    </FormDialog>
  );
}
