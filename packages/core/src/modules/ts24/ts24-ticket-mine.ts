import { ts24IsClosedStage, type CurrentUser, type Ts24Mine } from '@ts24-htkh/shared';
import type { OdooClient } from '../../integrations/ts24/odoo-client';
import type { Ts24TicketStore } from '../../unit-of-work';
import type { Ts24SessionService } from './ts24-session.service';

type Deps = { session: Ts24SessionService; odoo: () => OdooClient; tickets: Ts24TicketStore };
const WEEK_MS = 7 * 86_400_000;
const SYNC_MAX = 50;
type StageRec = { id: number; stage_id: [number, string] | false; close_date: string | false };

/** Odoo trả close_date dạng 'YYYY-MM-DD HH:mm:ss' theo UTC. */
const utcIso = (s: string) => `${s.replace(' ', 'T')}Z`;

/** Ticket của tôi (mở + đóng trong 7 ngày); sync: đọc trạng thái trên TS24 cho tối đa 50 ticket mở mới nhất. */
export async function ts24MineTickets(deps: Deps, actor: CurrentUser, sync: boolean): Promise<Ts24Mine> {
  const since = new Date(Date.now() - WEEK_MS);
  const rows = await deps.tickets.listMine(actor.id, since);
  const open = rows.filter((r) => r.status === 'created').slice(0, SYNC_MAX);
  if (!sync || open.length === 0) return { items: rows.map((r) => ({ ...r, stage: null })), synced: [] };

  const ids = open.map((r) => r.odooId);
  const recs = await deps.session.withSession(actor, (sid) =>
    deps.odoo().callKw<StageRec[]>(sid, 'helpdesk.ticket', 'search_read', [[['id', 'in', ids]]], {
      fields: ['stage_id', 'close_date'],
    }),
  );
  const stage = new Map<number, string>(ids.map((id) => [id, '']));
  const closedIds: number[] = [];
  const closedAt: Record<number, string> = {};
  for (const r of recs) {
    const [sId, sName] = r.stage_id || [0, ''];
    stage.set(r.id, sName);
    if (!ts24IsClosedStage(sId, sName)) continue;
    closedIds.push(r.id);
    if (r.close_date) closedAt[r.id] = utcIso(r.close_date);
  }
  if (closedIds.length === 0) return { items: rows.map((r) => ({ ...r, stage: stage.get(r.odooId) ?? null })), synced: [] };

  await deps.tickets.markClosed(actor.id, closedIds, closedAt);
  const fresh = await deps.tickets.listMine(actor.id, since);
  const synced = open.filter((r) => closedIds.includes(r.odooId)).map((r) => r.name || String(r.odooId));
  return { items: fresh.map((r) => ({ ...r, stage: stage.get(r.odooId) ?? null })), synced };
}
