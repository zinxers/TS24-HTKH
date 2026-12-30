'use client';

import { useEffect, useRef, useState } from 'react';
import { TS24_EXCEL_MAX_BYTES, ts24DraftRows, ts24KenhRows, type Ts24CreateEmailInput } from '@ts24-htkh/shared';
import { apiClient } from '../../../lib/api-client';
import { errorMessage } from '../../../lib/errors';
import type { Editable } from '../../kpi/useKpiDraft';
import { holdBatchLock } from '../batch-lock';
import { isTs24Auth } from '../ts24-errors';
import { runTicketBatch } from '../images/ticket-batch';
import type { ReadyTemplate } from '../images/useTicketBatch';
import { emailSummary, type EmailRow } from './email-status';

type Ctx = { template: ReadyTemplate; ticketType?: ReadyTemplate['ticketType']; tag?: ReadyTemplate['tag'] };

/** Lô Email: tuần tự (parallel 1), vì mỗi dòng gửi mail thật cho khách. Khuôn useExcelBatch. */
export function useEmailBatch({ userId, addRows, onAuth }: { userId: string; addRows: (rows: Editable[]) => void; onAuth: () => Promise<boolean> }) {
  const [rows, setRows] = useState<EmailRow[]>([]);
  const [phase, setPhase] = useState<'idle' | 'read' | 'run'>('idle');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const signal = useRef({ stopped: false });
  const loads = useRef(0);
  const reported = useRef(new Set<string>());
  const running = useRef(false);
  useEffect(() => () => void (signal.current.stopped = true), []);

  function reset(): void {
    if (running.current) return;
    loads.current++;
    setRows([]);
    setSummary(null);
    setError(null);
    reported.current.clear();
  }

  async function load(file: File): Promise<void> {
    if (running.current) return;
    reset();
    const my = loads.current;
    if (file.size > TS24_EXCEL_MAX_BYTES) return setError('File quá lớn (tối đa 4 MB)');
    setPhase('read');
    const read = () => apiClient.ts24.excelEmail(file);
    try {
      const got = await read().catch(async (e: unknown) => {
        if (isTs24Auth(e) && my === loads.current && (await onAuth())) return read();
        throw e;
      });
      if (my !== loads.current) return;
      setRows(got.map((r) => ({ ...r, id: crypto.randomUUID(), state: r.error || r.lookupError ? 'err' : 'wait' })));
    } catch (e) {
      if (my === loads.current) setError(errorMessage(e));
    } finally {
      if (my === loads.current) setPhase('idle');
    }
  }

  async function start({ template: t, ticketType = t.ticketType, tag = t.tag }: Ctx): Promise<void> {
    const items = rowsRef.current.filter((r) => r.state === 'wait').map((r) => ({ ...r }));
    if (running.current || items.length === 0) return;
    running.current = true;
    const unlock = holdBatchLock('draft', userId);
    signal.current = { stopped: false };
    setPhase('run');
    setError(null);
    setSummary(null);
    setProgress({ done: 0, total: items.length });
    const byId = new Map(items.map((r) => [r.id, r]));
    const kenh = ts24KenhRows(ticketType.name, tag.name, 'C');

    await runTicketBatch({
      items,
      parallel: 1,
      signal: signal.current,
      onAuth,
      onUpdate: (u) => {
        const r = Object.assign(byId.get(u.id)!, u);
        setRows((rs) => rs.map((x) => (x.id === u.id ? { ...r } : x)));
        setProgress({ done: items.filter((i) => i.state === 'ok' || i.state === 'err' || i.state === 'unknown').length, total: items.length });
      },
      send: async (item) => {
        const r = byId.get(item.id)!;
        const input: Ts24CreateEmailInput = {
          userId, mst: r.mst, email: r.email, title: r.title, mailBody: r.body,
          ticketType, tag, team: t.team, teamHead: t.teamHead, user: t.user, subject: t.subject,
          category: t.category, subCategory: t.subCategory,
          draft: { ...kenh, count: 1 },
        };
        const res = await apiClient.ts24.sendEmail(input);
        if (res.mailed === true) addRows(ts24DraftRows(res.name, kenh, r.title, 1)); // chỉ khi mail đã gửi
        return res;
      },
    }).finally(() => {
      running.current = false;
      unlock();
    });

    const ok = items.filter((i) => i.state === 'ok');
    if (ok.length > 0) window.dispatchEvent(new Event('ts24:tickets-changed'));
    const final = rowsRef.current.map((r) => byId.get(r.id) ?? r);
    const bad = final.filter((r) => (r.state === 'err' || r.state === 'unknown') && !reported.current.has(r.id));
    for (const r of bad) reported.current.add(r.id);
    setRows(final);
    setSummary(
      emailSummary(
        ok.length,
        ok.filter((r) => r.result?.mailed === true).length,
        ok.filter((r) => r.result?.closed).length,
        bad.length,
        items.filter((i) => i.state === 'wait').length,
      ),
    );
    setPhase('idle');
  }

  return { rows, phase, progress, summary, error, load, start, clear: reset, stop: () => void (signal.current.stopped = true) };
}
