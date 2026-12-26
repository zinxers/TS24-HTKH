import type { Ts24EmailExcelRow } from '@ts24-htkh/shared';
import { TS24_MAIL_UNSURE_MSG } from '@ts24-htkh/shared';
import type { ExcelTone } from '../excel/excel-status';
import type { BatchItem } from '../images/ticket-batch';

export type EmailRow = BatchItem & Ts24EmailExcelRow;

/** Chữ ở cột Trạng thái, nguyên văn bản cũ (Ts24.html:667-669, 764-776). */
export function emailStatus(r: EmailRow): { text: string; tone: ExcelTone } {
  switch (r.state) {
    case 'run':
      return { text: 'Đang tạo…', tone: 'run' };
    case 'unknown':
      return { text: `? ${TS24_MAIL_UNSURE_MSG} (có thể đã tạo ticket)`, tone: 'unknown' };
    case 'err':
      return { text: `✗ ${r.error || r.lookupError}`, tone: 'err' };
    case 'ok': {
      const res = r.result;
      const nm = res?.name ?? '';
      const pre = nm || `id ${res?.odooId}`; // khớp ts24-ticket-email.ts: tên rỗng thì cảnh báo dùng id Odoo
      const mailed = res?.mailed;
      const closed = !!res?.closed;
      const w = (res?.warning ?? '')
        .replace(`Đã tạo ticket ${pre} nhưng `, mailed ? '' : 'đã tạo nhưng ')
        .replace(`Đã tạo ticket ${pre}. `, '')
        .replace(`Đã đóng ticket ${pre} `, 'đã đóng ');
      const text =
        `${mailed === null ? '?' : '✓'} ${res?.contactCreated ? 'Đã tạo liên hệ, ' : ''}${nm || 'Đã tạo'}` +
        `${mailed ? ' đã gửi mail' + (closed ? ', đã đóng' : '') : ''}${w ? ` — ${w}` : ''}${mailed ? '' : '; chưa thêm dòng nháp'}`;
      if (mailed === null) return { text, tone: 'unknown' };
      return { text, tone: mailed && closed && !res?.warning ? 'ok' : 'warn' };
    }
    default: {
      const why = [r.maybeSent && 'Có thể đã gửi trong 7 ngày qua', r.dup && `Trùng dòng ${r.dup}`].filter(Boolean).join(', ');
      return why ? { text: `Chờ — ${why}`, tone: 'warn' } : { text: 'Chờ', tone: 'wait' };
    }
  }
}

/** Tổng kết lô (Ts24.html:824-825): x đã tạo, m đã gửi mail, z đã đóng, y lỗi, left còn chờ. */
export const emailSummary = (x: number, m: number, z: number, y: number, left: number): string =>
  `Đã tạo ${x} ticket, đã gửi mail ${m}, đã đóng ${z}; lỗi ${y} dòng${left ? `; còn ${left} dòng chờ` : ''}.`;
