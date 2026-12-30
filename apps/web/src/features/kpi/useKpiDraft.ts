'use client';

import { checkKpiRow, type KpiRowResult } from '@ts24-htkh/shared';
import { useCallback, useEffect, useState } from 'react';

/** Dòng nháp: các ô là chuỗi thô ('' = chưa chọn); `errors` theo field từ lần kiểm gần nhất (nhập Excel hoặc gửi). */
export interface DraftRow {
  rowId: string;
  ticket: string;
  kenh: string;
  phanLoai: string;
  noiDung: string;
  errors: Record<string, string>;
}

const blankRow = (): DraftRow => ({ rowId: crypto.randomUUID(), ticket: '', kenh: '', phanLoai: '', noiDung: '', errors: {} });

export type Editable = Partial<Pick<DraftRow, 'ticket' | 'kenh' | 'phanLoai' | 'noiDung'>>;

/** Phần gửi lên API / lưu máy: bỏ `errors`. */
export const toInput = ({ rowId, ticket, kenh, phanLoai, noiDung }: DraftRow) => ({ rowId, ticket, kenh, phanLoai, noiDung });

/** Ô chọn còn trống: server chỉ nói "không hợp lệ", ở đây nói đúng việc phải làm. */
const EMPTY_MSG: Record<string, string> = { kenh: 'Chưa chọn kênh - tình trạng', phanLoai: 'Chưa chọn phân loại' };

/** Lỗi đầu tiên của mỗi field. */
function firstErrors(list: { field: string; message: string }[], row: DraftRow): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const e of list) errors[e.field] ??= (!row[e.field as 'kenh'] && EMPTY_MSG[e.field]) || e.message;
  return errors;
}

/** Gắn lỗi theo luật của server ngay khi thêm dòng có sẵn nội dung (Excel): thấy ô thiếu trước khi bấm Gửi. */
const withErrors = (r: DraftRow): DraftRow => ({ ...r, errors: firstErrors(checkKpiRow(toInput(r)).errors, r) });

const keyOf = (userId: string) => `ts24-htkh:kpi-draft:${userId}`;

const ROW_ID = /^[A-Za-z0-9-]{8,64}$/;

function load(userId: string): DraftRow[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(keyOf(userId)) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return (parsed as DraftRow[]).filter((r) => typeof r?.rowId === 'string' && ROW_ID.test(r.rowId)).map((r) => ({
      rowId: r.rowId,
      ticket: String(r.ticket ?? ''),
      kenh: String(r.kenh ?? ''),
      phanLoai: String(r.phanLoai ?? ''),
      noiDung: String(r.noiDung ?? ''),
      errors: {},
    }));
  } catch {
    return [];
  }
}

/** Báo trong cùng tab: sự kiện `storage` chỉ tới tab khác. */
const ADDED = 'ts24-htkh:kpi-draft-added';
type Added = { userId: string; rows: DraftRow[] };

/**
 * Nối dòng vào nháp đã lưu và ghi ngay localStorage, không chờ React: gọi được cả khi màn hình đã rời
 * (vd lô ticket TS24 chạy xong sau khi người dùng chuyển trang). Trả về các dòng mới.
 */
export function appendDraftRows(userId: string, add: Editable[]): DraftRow[] {
  const rows = add.map((r) => ({ rowId: crypto.randomUUID(), ticket: '', kenh: '', phanLoai: '', noiDung: '', ...r, errors: {} }));
  try {
    localStorage.setItem(keyOf(userId), JSON.stringify([...load(userId), ...rows].map(toInput)));
  } catch {
    /* không lưu được thì thôi */
  }
  window.dispatchEvent(new CustomEvent<Added>(ADDED, { detail: { userId, rows } }));
  return rows;
}

/** Dòng chưa nhập gì, vd dòng cuối vừa thêm bằng Enter. */
export const isBlankRow = (r: DraftRow) => ![r.ticket, r.kenh, r.phanLoai, r.noiDung].some((s) => s.trim());

/** Số dòng nháp có nội dung đang lưu trên máy. */
export const countDraftRows = (userId: string) => load(userId).filter((r) => !isBlankRow(r)).length;

export function clearDraft(userId: string): void {
  try {
    localStorage.removeItem(keyOf(userId));
  } catch {
    /* localStorage bị chặn thì không có gì để xóa */
  }
}

/** Nháp nhập KPI tự lưu ở localStorage theo người dùng; localStorage hỏng thì vẫn dùng được trong phiên. */
export function useKpiDraft(userId: string) {
  const [rows, setRows] = useState<DraftRow[]>(() => load(userId));

  const applyResults = (results: KpiRowResult[]) =>
    setRows((rs) =>
      rs.flatMap((r) => {
        const res = results.find((x) => x.rowId === r.rowId);
        if (!res) return [r];
        if (res.status === 'ok') return [];
        return [{ ...r, errors: firstErrors(res.errors, r) }];
      }),
    );

  // Tab khác ghi nháp thì nạp lại; ghi lại cùng nội dung không phát sự kiện nên không lặp.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === keyOf(userId)) setRows(load(userId));
    };
    window.addEventListener('storage', onStorage);
    // Màn đang mở giữ `rows` riêng: không nhận dòng mới thì lần sửa kế tiếp ghi đè mất chúng.
    const onAdded = (e: Event) => {
      const { userId: owner, rows: added } = (e as CustomEvent<Added>).detail;
      if (owner === userId) setRows((rs) => [...rs, ...added.map(withErrors)]);
    };
    window.addEventListener(ADDED, onAdded);
    // Dòng thêm sau lần vẽ đầu nhưng trước khi kịp nghe: đọc ngay ở đây, trước khi effect lưu bên dưới ghi đè.
    const stored = load(userId);
    setRows((rs) => {
      const missed = stored.filter((s) => !rs.some((r) => r.rowId === s.rowId));
      return missed.length ? [...rs, ...missed.map(withErrors)] : rs;
    });
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(ADDED, onAdded);
    };
  }, [userId]);

  useEffect(() => {
    try {
      localStorage.setItem(keyOf(userId), JSON.stringify(rows.map(toInput)));
    } catch {
      /* không lưu được thì thôi */
    }
  }, [userId, rows]);

  // Giữ nguyên qua các lần vẽ: EntryRow bọc memo.
  const updateRow = useCallback(
    (rowId: string, patch: Editable) =>
      setRows((rs) =>
        rs.map((r) => {
          if (r.rowId !== rowId) return r;
          const errors = { ...r.errors };
          for (const field of Object.keys(patch)) delete errors[field];
          return { ...r, ...patch, errors };
        }),
      ),
    [],
  );

  return {
    rows,
    /** Thêm dòng trống ở cuối; trả rowId mới. */
    addRow: () => {
      const row = blankRow();
      setRows((rs) => [...rs, row]);
      return row.rowId;
    },
    /** Chèn bản sao ngay dưới dòng gốc, để trống Ticket; trả rowId mới. */
    duplicateRow: (rowId: string) => {
      const copy = blankRow();
      setRows((rs) =>
        rs.flatMap((r) => (r.rowId === rowId ? [r, { ...copy, kenh: r.kenh, phanLoai: r.phanLoai, noiDung: r.noiDung }] : [r])),
      );
      return copy.rowId;
    },
    /** Nối các dòng có sẵn nội dung (vd ticket TS24 vừa tạo), mỗi dòng một rowId mới. */
    addRows: (add: Editable[]) => appendDraftRows(userId, add).map(withErrors),
    /** Xóa toàn bộ nháp; effect ghi localStorage `[]`. */
    clearRows: () => setRows([]),
    /** Thay toàn bộ nháp bằng các dòng này (rowId mới); lưu máy qua effect như mọi thay đổi khác. */
    replaceRows: (add: Editable[]) => {
      const added = add.map((r) => withErrors({ ...blankRow(), ...r }));
      setRows(added);
      return added;
    },
    updateRow,
    removeRow: (rowId: string) => setRows((rs) => rs.filter((r) => r.rowId !== rowId)),
    /** Bỏ dòng đã ghi nhận; dòng lỗi ở lại kèm lỗi theo field (lỗi đầu tiên của mỗi field). */
    applyResults,
    /** Kiểm dòng bằng đúng luật của server, gắn lỗi vào ô; trả về các dòng sai. Bỏ qua dòng trống, trừ khi mọi dòng đều trống. */
    markErrors: (): KpiRowResult[] => {
      const filled = rows.filter((r) => !isBlankRow(r));
      const bad = (filled.length > 0 ? filled : rows).flatMap((r) => {
        const { errors } = checkKpiRow(toInput(r));
        return errors.length > 0 ? [{ rowId: r.rowId, status: 'error' as const, errors }] : [];
      });
      applyResults(bad);
      return bad;
    },
  };
}
