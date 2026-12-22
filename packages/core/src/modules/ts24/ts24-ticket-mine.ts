import { ts24IsClosedStage, type CurrentUser, type Ts24Mine } from '@ts24-htkh/shared';
import type { OdooClient } from '../../integrations/ts24/odoo-client';
import type { Ts24TicketStore } from '../../unit-of-work';
import type { Ts24SessionService } from './ts24-session.service';

type Deps = { session: Ts24SessionService; odoo: () => OdooClient; tickets: Ts24TicketStore };
const WEEK_MS = 7 * 86_400_000;
const SYNC_MAX = 50;
type StageRec = { id: number; name: string; stage_id: [number, string] | false; close_date: string | false };

/** Odoo trả close_date dạng 'YYYY-MM-DD HH:mm:ss' theo UTC. */
const utcIso = (s: string) => `${s.replace(' ', 'T')}Z`;

/**
 * Ticket của tôi (mở + đóng trong 7 ngày); sync: đọc trạng thái trên TS24 cho tối đa 50 ticket mở mới nhất,
 * và đọc lại tên cho tối đa 50 ticket đã đóng chưa có tên (lần đọc tên ngay sau create bị lỗi).
 */
export async function ts24MineTickets(deps: Deps, actor: CurrentUser, sync: boolean): Promise<Ts24Mine> {
  const since = new Date(Date.now() - WEEK_MS);
  const rows = await deps.tickets.listMine(actor.id, since);
  const open = rows.filter((r) => r.status === 'created').slice(0, SYNC_MAX);
  // Hạn mức riêng: ticket đã đóng không lấy được tên không được chiếm chỗ của ticket đang mở.
  const targets = [...open, ...rows.filter((r) => r.status !== 'created' && !r.name).slice(0, SYNC_MAX)];
  if (!sync || targets.length === 0) return { items: rows.map((r) => ({ ...r, stage: null })), synced: [] };

  const ids = targets.map((r) => r.odooId);
  const openIds = new Set(open.map((r) => r.odooId));
  const unnamed = new Set(targets.filter((r) => !r.name).map((r) => r.odooId));
  const names = new Map<number, string>();
  const recs = await deps.session.withSession(actor, (sid) =>
    deps.odoo().callKw<StageRec[]>(sid, 'helpdesk.ticket', 'search_read', [[['id', 'in', ids]]], {
      fields: ['stage_id', 'close_date', 'name'],
    }),
  );
  const stage = new Map<number, string>(ids.map((id) => [id, '']));
  const closedIds: number[] = [];
  const closedAt: Record<number, string> = {};
  for (const r of recs) {
    const [sId, sName] = r.stage_id || [0, ''];
    stage.set(r.id, sName);
    if (unnamed.has(r.id) && r.name) names.set(r.id, r.name);
    // Ticket đã đóng chỉ lấy tên: ghi đóng lại sẽ đè closed_at.
    if (!openIds.has(r.id) || !ts24IsClosedStage(sId, sName)) continue;
    closedIds.push(r.id);
    if (r.close_date) closedAt[r.id] = utcIso(r.close_date);
  }
  if (closedIds.length === 0 && names.size === 0) {
    return { items: rows.map((r) => ({ ...r, stage: stage.get(r.odooId) ?? null })), synced: [] };
  }

  // Lỗi ghi tên không làm hỏng trang: lần đồng bộ sau đọc lại.
  for (const [id, name] of names) await deps.tickets.setName(actor.id, id, name).catch(() => undefined);
  if (closedIds.length > 0) await deps.tickets.markClosed(actor.id, closedIds, closedAt);
  const fresh = await deps.tickets.listMine(actor.id, since);
  const synced = open.filter((r) => closedIds.includes(r.odooId)).map((r) => r.name || names.get(r.odooId) || String(r.odooId));
  return { items: fresh.map((r) => ({ ...r, stage: stage.get(r.odooId) ?? null })), synced };
}
