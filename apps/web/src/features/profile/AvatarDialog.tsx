'use client';

import type { CurrentUser } from '@ts24-htkh/shared';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Avatar } from '../../components/Avatar';
import { FormDialog } from '../../components/FormDialog';
import { resizeAvatar } from './resize-image';

/** Hộp thoại đặt hoặc gỡ ảnh đại diện của mình. Chọn ảnh chỉ xem trước; lưu và gỡ do nơi gọi xác nhận. */
export function AvatarDialog({
  user,
  onError,
  onSave,
  onRemove,
  ...common
}: {
  user: Pick<CurrentUser, 'id' | 'fullName' | 'avatarKey'>;
  error: string | null;
  busy: boolean;
  onError: (message: string | null) => void;
  onCancel: () => void;
  onSave: (blob: Blob) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  // Lần chọn mới nhất; đóng hộp cũng tăng số này nên kết quả về muộn bị bỏ.
  const latest = useRef(0);

  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    setPreview(url);
    return () => {
      setPreview(null);
      URL.revokeObjectURL(url);
    };
  }, [blob]);

  useEffect(
    () => () => {
      latest.current += 1;
    },
    [],
  );

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const turn = ++latest.current;
    onError(null);
    setBlob(null);
    try {
      const resized = await resizeAvatar(file);
      if (turn === latest.current) setBlob(resized);
    } catch (err) {
      if (turn === latest.current) onError((err as Error).message);
    }
  }

  return (
    <FormDialog
      title="Ảnh đại diện"
      submitLabel="Lưu"
      submitDisabled={!blob}
      hint="Ảnh được cắt vuông ở giữa."
      {...common}
      onSubmit={() => blob && onSave(blob)}
    >
      <div className="avatar-pick">
        {preview ? (
          <span className="avatar s96" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh xem trước là blob: trong trình duyệt */}
            <img src={preview} alt="" />
          </span>
        ) : (
          <Avatar userId={user.id} fullName={user.fullName} avatarKey={user.avatarKey} size={96} />
        )}
        <div className="row">
          <button type="button" className="btn btn-secondary" disabled={common.busy} onClick={() => input.current!.click()}>
            Chọn ảnh
          </button>
          {user.avatarKey && (
            <button type="button" className="btn btn-secondary remove" disabled={common.busy} onClick={onRemove}>
              Gỡ ảnh
            </button>
          )}
        </div>
        {/* Xóa value khi bấm: chọn lại đúng file vừa chọn vẫn có sự kiện change. */}
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          aria-label="Chọn ảnh"
          onClick={(e) => {
            e.currentTarget.value = '';
          }}
          onChange={(e) => void pick(e)}
        />
      </div>
    </FormDialog>
  );
}
