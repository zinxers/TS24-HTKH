/** Báo lỗi tải dữ liệu kèm nút tải lại. Chỉ dùng cho lỗi tải; lỗi thao tác (lưu, xuất file) dùng `banner-error`. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="banner-error load-error">
      <span role="alert">{message}</span>
      <button type="button" className="text-btn" onClick={onRetry}>
        Thử lại
      </button>
    </div>
  );
}
