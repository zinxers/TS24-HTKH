/** Báo lỗi tải dữ liệu kèm nút tải lại. Chỉ dùng cho lỗi tải; lỗi thao tác (lưu, xuất file) dùng `banner-error`. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  // Tải lại thì cả khối này mất: chuyển focus sang khối chứa nó để Tab đi tiếp từ đây, không về đầu trang.
  const retry = (button: HTMLElement) => {
    const box = button.parentElement!.parentElement!;
    box.tabIndex = -1;
    box.dataset.retry = '';
    box.focus({ preventScroll: true });
    onRetry();
  };
  return (
    <div className="banner-error load-error">
      <span role="alert">{message}</span>
      <button type="button" className="text-btn" onClick={(e) => retry(e.currentTarget)}>
        Thử lại
      </button>
    </div>
  );
}
