'use client';

import { useEffect, useRef, useState } from 'react';
import {
  TS24_CLOSE_BATCH,
  TS24_LOOKUP_MAX,
  TS24_PARALLEL,
  fillTs24LogNote,
  parseTs24ImageName,
  ts24DraftRows,
  ts24KenhRows,
  ts24Stamp,
  ts24Title,
  type Ts24Partner,
  type Ts24Pick,
  type Ts24TicketTemplate,
} from '@ts24-htkh/shared';
import { ApiError, apiClient } from '../../../lib/api-client';
import { errorMessage } from '../../../lib/errors';
import type { Editable } from '../../kpi/useKpiDraft';
import { holdBatchLock } from '../batch-lock';
import { isTs24Auth } from '../ts24-errors';
import { prepareImage } from './prepare-image';
import { runTicketBatch, type BatchItem } from './ticket-batch';

const MAX_FILE = 5 * 1024 * 1024; // Ts24.html:444

/** Một ảnh: `wait` = hợp lệ, chờ gửi; `err` ở bước xem trước thì không bao giờ gửi. */
export type ImageRow = BatchItem & {
  file: File;
  mst: string;
  kenhCode: 'C' | 'PI';
  noiDung: string;
  partner: { id: number; name: string } | null;
  candidates: Ts24Partner[];
  closed: boolean;
};
export type ReadyTemplate = Ts24TicketTemplate & { ticketType: Ts24Pick; tag: Ts24Pick; team: Ts24Pick };
type Ctx = { template: ReadyTemplate; dateKey: string; fullName: string };

function parseRow(file: File): ImageRow {
  const p = parseTs24ImageName(file.name); // tên gốc, không phải tên .jpg sau khi thu nhỏ
  const row: ImageRow = { id: crypto.randomUUID(), state: 'wait', file, mst: '', kenhCode: 'C', noiDung: '', partner: null, candidates: [], closed: false };
  if (!p.ok) return { ...row, state: 'err', error: p.error };
  Object.assign(row, { mst: p.mst, kenhCode: p.kenhCode, noiDung: p.noiDung });
  return file.size > MAX_FILE ? { ...row, state: 'err', error: 'Ảnh lớn hơn 5 MB' } : row;
}

export function useTicketBatch({ userId, addRows, onAuth }: { userId: string; addRows: (rows: Editable[]) => void; onAuth: () => Promise<boolean> }) {
  const [rows, setRows] = useState<ImageRow[]>([]);
  const [phase, setPhase] = useState<'idle' | 'lookup' | 'run'>('idle');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const signal = useRef({ stopped: false });
  const reported = useRef(new Set<string>()); // dòng lỗi đã đếm trong một tóm tắt trước
  useEffect(() => () => void (signal.current.stopped = true), []);

  async function addFiles(files: File[]): Promise<void> {
    setPhase('lookup');
    setError(null);
    setSummary(null);
    const add = files.map(parseRow);
    const msts = [...new Set(add.filter((r) => r.state === 'wait').map((r) => r.mst))];
    try {
      const found = new Map<string, Pick<ImageRow, 'partner' | 'candidates'> & { error: string }>();
      for (let i = 0; i < msts.length; i += TS24_LOOKUP_MAX)
        for (const it of await apiClient.ts24.lookup(msts.slice(i, i + TS24_LOOKUP_MAX))) found.set(it.mst, it);
      for (const r of add.filter((x) => x.state === 'wait')) {
        const it = found.get(r.mst);
        if (it?.partner) Object.assign(r, { partner: { id: it.partner.id, name: it.partner.name }, candidates: it.candidates });
        else Object.assign(r, { state: 'err', error: it?.error || `Không tìm thấy khách hàng có MST ${r.mst}` });
      }
      setRows((rs) => [...rs, ...add]);
      setPhase('idle');
    } catch (e) {
      setPhase('idle');
      if (isTs24Auth(e) && (await onAuth())) return addFiles(files); // tra khách chỉ đọc, thử lại an toàn
      setError(errorMessage(e));
    }
  }

  async function start(ctx: Ctx): Promise<void> {
    const items = rowsRef.current.filter((r) => r.state === 'wait').map((r) => ({ ...r }));
    if (items.length === 0) return;
    // Giữ tới khi đóng xong ticket cuối lô: đăng xuất giữa chừng thì ticket còn mở, nháp thiếu dòng.
    const unlock = holdBatchLock('draft', userId);
    await run(items, ctx).finally(unlock);
  }

  async function run(items: ImageRow[], { template: t, dateKey, fullName }: Ctx): Promise<void> {
    signal.current = { stopped: false };
    setPhase('run');
    setError(null);
    setSummary(null);
    setProgress({ done: 0, total: items.length });
    const byId = new Map(items.map((r) => [r.id, r]));
    let drafts = 0;
    const saveDraft = (r: ImageRow, name: string) => {
      const draft = ts24DraftRows(name, ts24KenhRows(t.ticketType.name, t.tag.name, r.kenhCode), r.noiDung);
      addRows(draft);
      drafts += draft.length;
    };
    const merge = (patch: Map<string, ImageRow>) => setRows((rs) => rs.map((r) => patch.get(r.id) ?? r));

    await runTicketBatch({
      items,
      parallel: TS24_PARALLEL,
      signal: signal.current,
      onAuth,
      onUpdate: (u) => {
        merge(new Map([[u.id, { ...byId.get(u.id)!, ...u }]]));
        setProgress({ done: items.filter((i) => i.state === 'ok' || i.state === 'err' || i.state === 'unknown').length, total: items.length });
      },
      send: async (item) => {
        const r = byId.get(item.id)!;
        let image;
        try {
          image = await prepareImage(r.file);
        } catch (e) {
          // Chưa gửi gì lên server: báo lỗi chắc chắn (`err`) thay vì `unknown`.
          throw new ApiError('IMAGE', 400, e instanceof Error ? e.message : 'Không đọc được ảnh, hãy chọn ảnh khác');
        }
        const kenh = ts24KenhRows(t.ticketType.name, t.tag.name, r.kenhCode);
        const res = await apiClient.ts24.createTicket({
          userId,
          kind: 'image',
          autoClose: false,
          partnerId: r.partner!.id,
          mst: r.mst,
          kenhCode: r.kenhCode,
          title: ts24Title(r.kenhCode, t.abbrev, r.mst, dateKey),
          draft: { ...kenh, count: 2 },
          noiDung: r.noiDung,
          logNote: fillTs24LogNote(t.logNote, {
            hoTen: fullName,
            nhom: t.nhom,
            noiDung: r.noiDung,
            hinhThuc: kenh.kenh2,
            tiepNhan: ts24Stamp(dateKey, r.file.lastModified),
            hoanTat: ts24Stamp(dateKey, r.file.lastModified + 600_000),
          }),
          ticketType: t.ticketType,
          tag: t.tag,
          team: t.team,
          teamHead: t.teamHead,
          user: t.user,
          subject: t.subject,
          category: t.category,
          subCategory: t.subCategory,
          image,
        });
        if (res.name) saveDraft(r, res.name); // ngay khi ✓: tắt máy giữa lô không mất nháp
        return res;
      },
    });

    // Cuối lô (hoặc sau khi Dừng): đóng ticket vừa tạo theo nhóm, lỗi đóng không đổi ✓.
    const ok = items.filter((i) => i.state === 'ok' && i.result);
    const unnamed = ok.filter((r) => !r.result!.name);
    let closeError: string | null = null;
    for (let i = 0; i < ok.length; i += TS24_CLOSE_BATCH) {
      const group = ok.slice(i, i + TS24_CLOSE_BATCH);
      try {
        const res = await apiClient.ts24.closeTickets(group.map((r) => r.result!.odooId));
        for (const r of group) {
          r.closed = res.closed.includes(r.result!.odooId);
          r.result = { ...r.result!, name: res.names[r.result!.odooId] || r.result!.name };
        }
      } catch (e) {
        closeError ??= `Chưa đóng được ticket: ${errorMessage(e)}`;
      }
    }
    for (const r of unnamed) saveDraft(r, r.result!.name); // tên chỉ có sau bước đóng
    if (ok.length > 0) window.dispatchEvent(new Event('ts24:tickets-changed')); // làm mới số ticket mở ở thanh trên

    const final = rowsRef.current.map((r) => byId.get(r.id) ?? r);
    const bad = final.filter((r) => (r.state === 'err' || r.state === 'unknown') && !reported.current.has(r.id));
    for (const r of bad) reported.current.add(r.id);
    setRows(final);
    setError(closeError);
    setSummary(
      `Đã tạo ${ok.length} (đã đóng ${ok.filter((r) => r.closed).length}), thêm ${drafts} dòng nháp vào Báo cáo; lỗi ${bad.length}`,
    );
    setPhase('idle');
  }

  /** Đổi khách của một dòng còn chờ; lô đang chạy thì bỏ qua. */
  function pickPartner(rowId: string, { id, name }: Ts24Partner): void {
    if (phase === 'run') return;
    setRows((rs) => rs.map((r) => (r.id === rowId && r.state === 'wait' ? { ...r, partner: { id, name } } : r)));
  }

  /** Xóa danh sách ảnh và tóm tắt; chỉ gọi khi lô không chạy. */
  function clear(): void {
    setRows([]);
    setSummary(null);
    setError(null);
    reported.current.clear();
  }

  return { rows, phase, progress, summary, error, addFiles, pickPartner, start, clear, stop: () => void (signal.current.stopped = true) };
}
