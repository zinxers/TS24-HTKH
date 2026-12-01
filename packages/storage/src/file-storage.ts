/** Kho file private. Đường dẫn là `thư-mục/tên.ext`, không có `/` đầu. */
export interface FileStorage {
  /** Không ghi đè: đường dẫn đã có thì ném lỗi. */
  put(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** null khi không có file. */
  get(path: string): Promise<Uint8Array | null>;
  /** Không có file vẫn thành công. */
  remove(path: string): Promise<void>;
}

/** Kho file lỗi hoặc không phản hồi. Thông báo không chứa khóa hay URL nội bộ. */
export class StorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageError';
  }
}
