'use client';

import { useId, useState } from 'react';

/** Vùng thả một file .xlsx; `columns` là quy cách cột, `disabled` khi đang đọc file hoặc đang tạo ticket. */
export function ExcelDropZone({ columns, disabled, onFile }: { columns: string; disabled: boolean; onFile: (file: File) => void }) {
  const columnsId = useId();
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
        const f = e.dataTransfer.files[0];
        if (!disabled && f) onFile(f);
      }}
    >
      <input
        type="file"
        accept=".xlsx"
        aria-label="Chọn file"
        aria-describedby={columnsId}
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = ''; // chọn lại cùng file vẫn bắn change
          if (f) onFile(f);
        }}
      />
      <span>Kéo file Excel vào đây hoặc <u>Chọn file</u></span>
      <span id={columnsId}>{columns}</span>
    </label>
  );
}
