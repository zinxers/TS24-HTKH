import { checkHeader, dataRows, normEmail, parseVnTimestamp, unquote } from './cells';
import { HEADERS, type Reject, type TicketIn } from './model';

const MAX_INT4 = 2_147_483_647;

export const extractMst = (title: string): string => /\b\d{10}(?:-\d{3})?\b/.exec(title)?.[0] ?? '';

export function mapTickets(matrix: string[][] | undefined): { tickets: TicketIn[]; rejects: Reject[] } {
  const tickets: TicketIn[] = [];
  const rejects: Reject[] = [];
  if (!matrix || matrix.length === 0) return { tickets, rejects };
  checkHeader('TICKET_TS24', matrix[0] ?? [], HEADERS.TS24);
  const seen = new Set<number>();
  for (const { row, cells } of dataRows(matrix)) {
    const c = (i: number) => (cells[i] ?? '').trim();
    const email = normEmail(c(1));
    const createdAt = parseVnTimestamp(c(0));
    const closedRaw = c(12);
    const odooId = /^\d+$/.test(c(3)) ? Number(c(3)) : 0;
    const status = c(11) === 'Đã tạo' ? 'created' : c(11) === 'Đã đóng' ? 'closed' : null;
    // Dòng Đã tạo không có closed_at: bỏ Thời điểm đóng nếu có (bản cũ có thể để sót).
    const closedAt = status === 'closed' && closedRaw ? parseVnTimestamp(closedRaw) : null;
    const kind = c(13) === 'Email' ? 'email' : c(13) === 'Ticket' || c(13) === '' ? 'image' : null;
    const reason = !email ? 'Email trống'
      : !createdAt ? 'Thời điểm tạo không đọc được'
        : odooId < 1 || !Number.isSafeInteger(odooId) ? 'Odoo ID không hợp lệ'
          : odooId > MAX_INT4 ? 'Mã Odoo quá lớn'
          : seen.has(odooId) ? 'Odoo ID trùng'
            : !status ? 'Trạng thái không hợp lệ'
              : !kind ? 'Loại không hợp lệ'
                : status === 'closed' && !closedRaw ? 'Thiếu thời điểm đóng'
                : status === 'closed' && !closedAt ? 'Thời điểm đóng không đọc được'
                  : null;
    if (reason || !createdAt || !status || !kind) { rejects.push({ tab: 'TICKET_TS24', row, reason: reason ?? '' }); continue; }
    seen.add(odooId);
    const title = unquote(c(5));
    tickets.push({
      row, email, odooId, name: c(4), mst: extractMst(title), kenh: c(8).startsWith('PI') ? 'PI' : 'C',
      title, noiDung: unquote(c(6)), kind, status, createdAt, closedAt,
    });
  }
  return { tickets, rejects };
}
