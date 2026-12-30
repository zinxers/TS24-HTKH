/** `excel`: lô có phần nhớ trên máy (last-batch); `draft`: lô ảnh và email, chỉ ghi nháp KPI. */
type Kind = 'excel' | 'draft';

const PREFIX: Record<Kind, string> = { excel: 'ts24-htkh:ts24-batch', draft: 'ts24-htkh:ts24-draft-batch' };

export const batchLockName = (kind: Kind, userId: string): string => `${PREFIX[kind]}:${userId}`;

/** Giữ khóa suốt lúc chạy lô để mọi tab biết; trả hàm nhả khóa. Trình duyệt không có Web Locks thì bỏ qua. */
export function holdBatchLock(kind: Kind, userId: string): () => void {
  let release = () => {};
  const done = new Promise<void>((r) => (release = r));
  void navigator.locks?.request(batchLockName(kind, userId), { mode: 'shared' }, () => done);
  return release;
}

/** Người này có lô TS24 nào đang chạy không, ở mọi tab. Trình duyệt lỗi khi hỏi thì coi như không có, để vẫn đăng xuất được. */
export async function batchRunning(userId: string): Promise<boolean> {
  const names = [batchLockName('excel', userId), batchLockName('draft', userId)];
  const locks = await navigator.locks?.query().catch(() => undefined);
  return !!locks?.held?.some((l) => names.includes(l.name ?? ''));
}
