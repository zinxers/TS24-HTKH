'use client';

import { useEffect, useRef, useState } from 'react';
import {
  TS24_EXCEL_MAX_BYTES,
  TS24_PARALLEL,
  fillTs24LogNote,
  ts24DraftRows,
  ts24KenhRows,
  ts24Stamp,
  ts24Title,
  type Ts24Partner,
} from '@ts24-htkh/shared';
import { apiClient } from '../../../lib/api-client';
import { errorMessage } from '../../../lib/errors';
import type { Editable } from '../../kpi/useKpiDraft';
import { isTs24Auth } from '../ts24-errors';
import { runTicketBatch } from '../images/ticket-batch';
import type { ReadyTemplate } from '../images/useTicketBatch';
import { claimWaiting, clearLastBatch, repickWaiting, saveLastBatch, waitingOf, type LastBatch } from './last-batch';
import { excelDups, excelSummary, type ExcelRow } from './excel-status';

type Ctx = { template: ReadyTemplate; dateKey: string; fullName: string; count: 1 | 2 };

type Options = { userId: string; addRows: (rows: Editable[]) => void; onAuth: () => Promise<boolean> };

/** Khóa giữ suốt lúc chạy lô: tab khác biết các dòng "chưa gửi" đang có nơi gửi. */
const lockName = (userId: string) => `ts24-htkh:ts24-batch:${userId}`;

export function useExcelBatch({ userId, addRows, onAuth }: Options) {
  const [rows, setRows] = useState<ExcelRow[]>([]);
  const [phase, setPhase] = useState<'idle' | 'read' | 'run'>('idle');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const signal = useRef({ stopped: false });
  const loads = useRef(0); // file chọn sau thắng file chọn trước mà đọc chậm hơn (Ts24.html:683)
  // Lô nạp lại, hoặc lô đã chạy mà còn dòng chờ: `claim` là các dòng phải nhận trước lần tạo tới (tab khác có thể đã nạp lại và tạo);
  // giữ một `id` để tạo tiếp không nhớ lặp dòng.
  const old = useRef<{ id: string; claim: LastBatch['rows'] | null } | null>(null);
  const [restored, setRestored] = useState(false);
  const running = useRef(false); // ref, không phải state: hai lần gọi trong cùng một tick vẫn thấy nhau
  useEffect(() => () => void (signal.current.stopped = true), []);

  function reset(): void {
    if (running.current) return;
    loads.current++;
    old.current = null;
    setRestored(false);
    setRows([]);
    setSummary(null);
    setError(null);
  }

  async function load(file: File): Promise<void> {
    if (running.current) return; // Ts24.html:682
    reset();
    const my = loads.current;
    if (file.size > TS24_EXCEL_MAX_BYTES) return setError('File quá lớn (tối đa 4 MB)');
    setPhase('read');
    const read = () => apiClient.ts24.excelTicket(file);
    try {
      // Đọc file và tra khách chỉ đọc: hết phiên TS24 thì đăng nhập rồi đọc lại một lần.
      const got = await read().catch(async (e: unknown) => {
        if (isTs24Auth(e) && my === loads.current && (await onAuth())) return read();
        throw e;
      });
      if (my !== loads.current) return;
      setRows(
        got.map((r) => ({ ...r, id: crypto.randomUUID(), state: r.error || !r.partner ? 'err' : 'wait', closed: false })),
      );
    } catch (e) {
      if (my === loads.current) setError(errorMessage(e));
    } finally {
      if (my === loads.current) setPhase('idle');
    }
  }

  /** Nạp các dòng chưa gửi của Lô trước vào danh sách; chưa gửi gì, người dùng vẫn bấm Tạo và xác nhận. */
  async function restore(waiting: LastBatch['rows']): Promise<void> {
    if (running.current) return;
    const locks = await navigator.locks?.query();
    if (locks?.held?.some((l) => l.name === lockName(userId))) return setError('Một lô đang chạy ở tab khác. Đợi lô đó xong rồi nạp lại.');
    if (running.current) return; // vừa bấm Tạo trong lúc hỏi khóa
    reset();
    old.current = { id: crypto.randomUUID(), claim: waiting };
    setRestored(true);
    setRows(
      waiting.flatMap((r) =>
        r.send ? [{ ...r.send, id: crypto.randomUUID(), line: r.line, mst: r.mst, noiDung: r.noiDung, candidates: r.send.candidates ?? [], error: '', lookupError: '', state: 'wait' as const, closed: false }] : [],
      ),
    );
  }

  async function start({ template: t, dateKey, fullName, count }: Ctx): Promise<void> {
    const items = rowsRef.current.filter((r) => r.state === 'wait').map((r) => ({ ...r }));
    if (running.current || items.length === 0) return; // lô đang chạy: không lấy lại dòng đang gửi
    if (old.current?.claim) {
      if (!claimWaiting(userId, old.current.claim)) return setError('Danh sách lô trước đã đổi ở tab khác nên không tạo, tránh trùng ticket. Kiểm tra trên TS24.');
      old.current.claim = null;
    } else if (!old.current) {
      // Chỉ nhớ lô gần nhất. Lô đang chạy ở tab khác tự ghi lại mục của nó ở lần đổi trạng thái kế tiếp.
      clearLastBatch(userId);
    }
    running.current = true;
    let unlock = () => {};
    const done = new Promise<void>((r) => (unlock = r));
    void navigator.locks?.request(lockName(userId), { mode: 'shared' }, () => done);
    signal.current = { stopped: false };
    setPhase('run');
    setError(null);
    setSummary(null);
    setProgress({ done: 0, total: items.length });
    const byId = new Map(items.map((r) => [r.id, r]));
    let drafts = 0;
    const batchId = old.current?.id ?? crypto.randomUUID();
    if (old.current) saveLastBatch(userId, batchId, rowsRef.current); // vừa nhận khỏi bộ nhớ: ghi lại ngay, tab đóng thì không mất dòng

    await runTicketBatch({
      items,
      parallel: TS24_PARALLEL,
      signal: signal.current,
      onAuth,
      onUpdate: (u) => {
        const r = Object.assign(byId.get(u.id)!, { closed: !!u.result?.closed });
        setRows((rs) => rs.map((x) => (x.id === u.id ? { ...r } : x)));
        // Chạy trước khi request đi, nên tab đóng giữa chừng vẫn còn dấu dòng đang gửi.
        saveLastBatch(userId, batchId, rowsRef.current.map((x) => byId.get(x.id) ?? x));
        setProgress({ done: items.filter((i) => i.state === 'ok' || i.state === 'err' || i.state === 'unknown').length, total: items.length });
      },
      send: async (item) => {
        const r = byId.get(item.id)!;
        const code = r.kenhCode as 'C' | 'PI'; // dòng `wait` đã qua ts24SheetRows: kênh chỉ là C hoặc PI
        const kenh = ts24KenhRows(t.ticketType.name, t.tag.name, code);
        const now = Date.now();
        const res = await apiClient.ts24.createTicket({
          userId,
          kind: 'excel',
          autoClose: true,
          partnerId: r.partner!.id,
          mst: r.mst,
          kenhCode: code,
          title: ts24Title(code, t.abbrev, r.mst, dateKey),
          draft: { ...kenh, count },
          noiDung: r.noiDung,
          logNote: fillTs24LogNote(t.logNote, {
            hoTen: fullName,
            nhom: t.nhom,
            noiDung: r.noiDung,
            hinhThuc: kenh.kenh2,
            tiepNhan: ts24Stamp(dateKey, now),
            hoanTat: ts24Stamp(dateKey, now + 600_000),
          }),
          ticketType: t.ticketType,
          tag: t.tag,
          team: t.team,
          teamHead: t.teamHead,
          user: t.user,
          subject: t.subject,
          category: t.category,
          subCategory: t.subCategory,
          image: null,
        });
        const draft = ts24DraftRows(res.name, kenh, r.noiDung, count);
        addRows(draft); // ngay khi ✓, không chờ hết lô (Ts24.html:751)
        drafts += draft.length;
        return res;
      },
    }).finally(() => {
      running.current = false;
      const left = waitingOf(userId, batchId);
      old.current = { id: batchId, claim: left.length > 0 ? left : null };
      unlock();
    });

    const ok = items.filter((i) => i.state === 'ok');
    if (ok.length > 0) window.dispatchEvent(new Event('ts24:tickets-changed')); // làm mới số ticket mở ở thanh trên
    setRows(rowsRef.current.map((r) => byId.get(r.id) ?? r));
    setSummary(excelSummary(ok.length, ok.filter((r) => r.closed).length, drafts, items.filter((i) => i.state === 'wait').length));
    setPhase('idle');
  }

  /** Đổi khách của một dòng còn chờ; lô đang chạy thì bỏ qua. */
  function pickPartner(rowId: string, { id, name }: Ts24Partner): void {
    if (running.current) return;
    const row = rowsRef.current.find((r) => r.id === rowId && r.state === 'wait');
    if (!row) return;
    setRows(rowsRef.current.map((r) => (r === row ? { ...r, partner: { id, name } } : r)));
    // Lô đã dừng hoặc vừa nạp lại đang được nhớ trên máy: ghi khách mới để lần nạp sau không dùng khách cũ.
    const batch = old.current;
    const saved = batch?.claim?.find((c) => c.line === row.line && c.mst === row.mst && c.noiDung === row.noiDung && c.send?.kenhCode === row.kenhCode && c.send.partner.id === row.partner?.id);
    if (batch?.claim && saved) batch.claim = repickWaiting(userId, batch.claim, saved, { id, name });
  }

  /** Bỏ các dòng chờ trùng với dòng trước trong file (cùng khách đang chọn). */
  const dropDups = () => setRows((rs) => {
    const drop = new Set(excelDups(rs).filter((r) => r.state === 'wait' && r.dup).map((r) => r.id));
    return rs.filter((r) => !drop.has(r.id));
  });

  return { rows, phase, progress, summary, error, restored, load, restore, pickPartner, start, dropDups, clear: reset, stop: () => void (signal.current.stopped = true) };
}
