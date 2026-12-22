export interface SentRow {
  rowId: string;
  ticket: string;
  kenh: string;
  phanLoai: string;
  noiDung: string;
  when: string;
}

/** Danh sách "Vừa gửi" trong phiên này, mới nhất trước. */
export function SentList({ rows }: { rows: SentRow[] }) {
  if (rows.length === 0) return null;
  return (
    <>
      <h2 className="sec-title">Vừa gửi</h2>
      <div className="sent">
        {rows.map((s) => (
          <div className="sent-row" key={s.rowId}>
            <span className="tick" aria-hidden="true">
              ✓
            </span>
            <span className="main">
              <b>{s.ticket}</b> · {s.kenh}
            </span>
            <span className="when">{s.when}</span>
            <span className="meta">
              {s.phanLoai} · {s.noiDung}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
