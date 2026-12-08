'use client';

import { useState } from 'react';

/** Vùng kéo thả + nút chọn ảnh; `disabled` khi đang tra khách hoặc đang tạo ticket. */
export function ImageDropZone({ disabled, onFiles }: { disabled: boolean; onFiles: (files: File[]) => void }) {
  const [over, setOver] = useState(false);
  return (
    <label
      className={`ts24-drop${over ? ' over' : ''}`}
      aria-disabled={disabled}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled && e.dataTransfer.files.length > 0) onFiles([...e.dataTransfer.files]);
      }}
    >
      <input
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        aria-label="Chọn ảnh"
        disabled={disabled}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ''; // chọn lại cùng ảnh vẫn bắn change
          if (files.length > 0) onFiles(files);
        }}
      />
      Kéo thả ảnh vào đây hoặc bấm chọn
      <span>Tên ảnh dạng MST-C|PI-Nội dung.jpg · jpg, jpeg, png · tối đa 5 MB</span>
    </label>
  );
}
