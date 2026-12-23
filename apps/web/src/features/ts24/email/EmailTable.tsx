'use client';

import { useState } from 'react';
import { emailStatus, type EmailRow } from './email-status';

const LIMIT = 80;

function Body({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  if (text.length <= LIMIT) return <>{text}</>;
  return (
    <button type="button" className="link-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? text : `${text.slice(0, LIMIT)}…`}
    </button>
  );
}

/** Bảng dòng Email: desktop là bảng; dưới 768px mỗi dòng một thẻ (css ts24-xl). */
export function EmailTable({ rows }: { rows: EmailRow[] }) {
  return (
    <div className="ts24-batch-wrap">
      <table className="ts24-batch ts24-xl ts24-em" aria-label="Dòng Email từ Excel">
        <colgroup>
          <col className="c-no" />
          <col className="c-mst" />
          <col className="c-khach" />
          <col className="c-email" />
          <col className="c-tt" />
          <col className="c-nd" />
          <col className="c-st" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Dòng</th>
            <th scope="col">MST</th>
            <th scope="col">Khách</th>
            <th scope="col">Email nhận</th>
            <th scope="col">Tiêu đề</th>
            <th scope="col">Nội dung</th>
            <th scope="col">Trạng thái</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const st = emailStatus(r);
            return (
              <tr key={r.id} className={`st-${r.state}`}>
                <td className="c-no num">{r.line}</td>
                <td className="c-mst">{r.mst || '–'}</td>
                <td className="c-khach">{r.company ? `${r.company.name} - ${r.company.vat || r.mst}` : '–'}</td>
                <td className="c-email">
                  {r.email || '–'}
                  {r.company && !r.error && (
                    <small className="muted" style={{ display: 'block' }}>
                      {r.contact ? `Liên hệ có sẵn: ${r.contact}` : 'Sẽ tạo liên hệ mới'}
                    </small>
                  )}
                </td>
                <td className="c-tt">{r.title || '–'}</td>
                <td className="c-nd"><Body text={r.body} /></td>
                <td className={`c-st tone-${st.tone}`}>{st.text}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
