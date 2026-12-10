'use client';

import {
  TS24_LOG_NOTE_DEFAULT,
  ts24KenhRows,
  ts24TicketRefSchema,
  ts24Title,
  type Ts24OptionField,
  type Ts24Pick,
  type Ts24TicketTemplate,
} from '@ts24-htkh/shared';
import { useState } from 'react';
import { BusyLabel } from '../../components/BusyLabel';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';
import { TemplateField } from './TemplateField';
import { isTs24Auth } from './ts24-errors';

type Info = Partial<Record<Ts24OptionField, Ts24Pick | null>>;
type Patch = (patch: Partial<Ts24TicketTemplate>) => void;

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()).replaceAll('-', '');

/** Mục 1: điền nhanh từ một ticket có sẵn. Lỗi mã hay lỗi API nằm ở tầng 3 của ô mã. */
export function FetchField({ id, onInfo, onAuthLost }: { id: string; onInfo: (info: Info) => void; onAuthLost: () => Promise<boolean> }) {
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ error?: string; hint?: string }>({});

  async function go() {
    const r = ts24TicketRefSchema.safeParse(ref);
    if (!r.success) return setMsg({ error: r.error.issues[0]?.message });
    setBusy(true);
    setMsg({});
    try {
      onInfo(await apiClient.ts24.info(r.data));
      setMsg({ hint: `Đã điền thông tin từ ${r.data}` });
    } catch (e) {
      if (!isTs24Auth(e)) setMsg({ error: errorMessage(e) });
      else if (await onAuthLost()) return await go(); // chỉ đọc: đăng nhập lại xong lấy lại an toàn
    } finally {
      setBusy(false);
    }
  }

  return (
    <TemplateField id={id} label="Điền nhanh từ một ticket có sẵn:" hint={msg.hint} error={msg.error}>
      <div className="ts24-fetch">
        <input
          id={id}
          placeholder="TICKET/…"
          autoComplete="off"
          aria-invalid={!!msg.error || undefined}
          value={ref}
          onChange={(e) => setRef(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            if (!busy) void go();
          }}
        />
        <button type="button" className="btn btn-secondary" disabled={busy} aria-busy={busy || undefined} onClick={() => void go()}>
          <BusyLabel busy={busy} label="Lấy thông tin" busyLabel="Đang lấy…" />
        </button>
      </div>
    </TemplateField>
  );
}

/** Mục 2 (chỉ Ticket): Kênh tiếp nhận, Tên viết tắt, xem trước tiêu đề. */
type TitleProps = { t: Ts24TicketTemplate; set: Patch; abbrevState: 'auto' | 'manual'; abbrevError?: string; onResetAbbrev: () => void };
export function TitleSection({ t, set, abbrevState, abbrevError, onResetAbbrev }: TitleProps) {
  return (
    <>
      <h3 className="ts24-sec">Tiêu đề</h3>
      <div className="ts24-grid">
        <TemplateField id="ts24-kenh" label="Kênh tiếp nhận mặc định" hint="C → [HT-C] · PI → [HT-PI]. Tạo từ ảnh và file Excel lấy theo từng ảnh / dòng.">
          <select id="ts24-kenh" value={t.kenhCode} onChange={(e) => set({ kenhCode: e.target.value as 'C' | 'PI' })}>
            <option value="C">C · Chat Nhận thông tin</option>
            <option value="PI">PI · PI Nhận thông tin</option>
          </select>
        </TemplateField>
        <TemplateField id="ts24-abbrev" label="Tên viết tắt" state={abbrevState} onReset={onResetAbbrev} error={abbrevError} hint="Chữ đầu họ + đệm, tên viết đủ, bỏ dấu (Phạm Đình Trữ → PDTRU)">
          <input id="ts24-abbrev" maxLength={20} aria-invalid={!!abbrevError || undefined} autoComplete="off" value={t.abbrev} onChange={(e) => set({ abbrev: e.target.value.toUpperCase() })} />
        </TemplateField>
      </div>
      <TemplateField id="ts24-title" label="Xem trước tiêu đề">
        <output id="ts24-title" className="ts24-ro">
          {ts24Title(t.kenhCode, t.abbrev, '<MST>', today())}
        </output>
      </TemplateField>
    </>
  );
}

/** Mục 4 (chỉ Ticket): xem trước 2 dòng nháp, tính như lúc tạo ticket. */
export function DraftRowsSection({ t }: { t: Ts24TicketTemplate }) {
  const r = ts24KenhRows(t.ticketType?.name ?? '', t.tag?.name ?? '', t.kenhCode);
  const rows: [string, string, string][] = [
    ['ts24-r1', 'Dòng 1 · Kênh tiếp nhận', r.kenh1],
    ['ts24-r2', 'Dòng 2 · Kênh hoàn thành', r.kenh2],
    ['ts24-r3', 'Phân loại Ticket', r.phanLoai],
  ];
  return (
    <>
      <h3 className="ts24-sec">Dòng nháp ở màn Báo cáo — mỗi ticket thêm 2 dòng</h3>
      <p className="ts24-note">
        Chỉ xem trước, không lưu: web tính lại cho từng ticket theo Kênh tiếp nhận, Ticket Type và Tags. Muốn khác thì sửa trên dòng nháp trước khi Gửi.
      </p>
      <div className="ts24-grid ts24-grid-3">
        {rows.map(([id, label, v]) => (
          <TemplateField key={id} id={id} label={label}>
            <output id={id} className="ts24-ro">
              {v || '—'}
            </output>
          </TemplateField>
        ))}
      </div>
    </>
  );
}

/** Mục 5 (chỉ Ticket): Nhóm và mẫu log note. */
export function LogNoteSection({ t, set }: { t: Ts24TicketTemplate; set: Patch }) {
  return (
    <>
      <h3 className="ts24-sec">Log note</h3>
      <div className="ts24-grid">
        <TemplateField id="ts24-nhom" label="Nhóm">
          <input id="ts24-nhom" maxLength={50} placeholder="vd iBH" value={t.nhom} onChange={(e) => set({ nhom: e.target.value })} />
        </TemplateField>
      </div>
      <div className="ts24-row">
        <label htmlFor="ts24-lognote">
          Mẫu log note — web tự điền <code>{'{hoTen}'}</code> <code>{'{nhom}'}</code> <code>{'{noiDung}'}</code> <code>{'{hinhThuc}'}</code>{' '}
          <code>{'{tiepNhan}'}</code> <code>{'{hoanTat}'}</code>
        </label>
        <textarea id="ts24-lognote" maxLength={4000} rows={8} value={t.logNote} onChange={(e) => set({ logNote: e.target.value })} />
      </div>
      <div className="ts24-actions">
        <button type="button" className="btn btn-secondary" onClick={() => set({ logNote: TS24_LOG_NOTE_DEFAULT })}>
          Dùng mẫu log note chuẩn
        </button>
      </div>
    </>
  );
}
