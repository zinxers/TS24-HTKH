/** Nút × tròn góc phải hộp thoại (Mốc 13a). Cùng điều kiện khóa với nút Hủy. */
export function DialogClose({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="dialog-x" aria-label="Đóng" onClick={onClick} disabled={disabled}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </button>
  );
}
