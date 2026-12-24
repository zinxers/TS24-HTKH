import {
  checkKpiRow,
  KENH,
  PHAN_LOAI,
  type CurrentUser,
  type Kenh,
  type KpiImportRow,
  type KpiRange,
  type KpiRowInput,
  type KpiRowResult,
  type KpiSubmitResult,
  type MyKpi,
  type PhanLoai,
} from '@ts24-htkh/shared';
import { ConflictError } from '../../errors';
import type { KpiRateStore, KpiReportStore, UnitOfWork } from '../../unit-of-work';
import { buildTableWorkbook } from '@ts24-htkh/xlsx-report';
import { lockActor } from '../auth/lock-actor';
import { myKpiSheets } from './kpi-export';
import { kpiExcelTemplate, kpiReadExcel } from './kpi-excel';
import { KpiPolicy } from './kpi.policy';

const MSG_OTHER_ACCOUNT = 'Trình duyệt đã đăng nhập tài khoản khác. Tải lại trang rồi gửi lại.';

export interface KpiReportServiceDeps {
  kpiReports: KpiReportStore;
  kpiRates: KpiRateStore;
  uow: UnitOfWork;
  now?: () => Date;
}

export class KpiReportService {
  constructor(private readonly deps: KpiReportServiceDeps) {}

  /**
   * Lưu một phần: dòng lỗi trả lỗi theo dòng, dòng hợp lệ vẫn ghi. Họ tên, team đọc lại từ DB lúc ghi.
   * row_id đã có (trùng trong lần gửi, gửi lại, của người khác) bị DB bỏ qua và vẫn trả ok, không tạo dòng mới.
   * `ownerId` là chủ nháp trên máy gửi: khác người đang đăng nhập thì không ghi dòng nào.
   */
  async submit(actor: CurrentUser, rows: unknown[], ownerId?: string): Promise<KpiSubmitResult> {
    KpiPolicy.assert(actor, 'kpi.submit');
    if (ownerId !== undefined && ownerId !== actor.id) throw new ConflictError(MSG_OTHER_ACCOUNT);
    const createdAt = (this.deps.now?.() ?? new Date()).toISOString();
    const toInsert = new Map<string, KpiRowInput>();
    const results = rows.map((input): KpiRowResult => {
      const { rowId, row, errors } = checkKpiRow(input);
      if (!row) return { rowId, status: 'error', errors };
      if (!toInsert.has(row.rowId)) toInsert.set(row.rowId, row);
      return { rowId, status: 'ok' };
    });
    if (toInsert.size > 0) {
      await this.deps.uow.transaction(async ({ users, kpiReports }) => {
        const me = await lockActor(users, actor.id);
        KpiPolicy.assert(me, 'kpi.submit');
        await kpiReports.insertMany(
          [...toInsert.values()].map((row) => ({
            rowId: row.rowId,
            userId: me.id,
            fullName: me.fullName,
            teamId: me.teamId,
            ticket: row.ticket,
            kenh: row.kenh,
            phanLoai: row.phanLoai,
            noiDung: row.noiDung,
          })),
        );
      });
    }
    return { createdAt, results };
  }

  /** Đọc file Excel thành các dòng chưa lưu; người dùng xem lại rồi mới gửi qua submit. */
  async readExcel(actor: CurrentUser, bytes: Uint8Array): Promise<{ rows: KpiImportRow[]; unmatched: number }> {
    KpiPolicy.assert(actor, 'kpi.submit');
    return kpiReadExcel(bytes);
  }

  excelTemplate(actor: CurrentUser): { fileName: 'KPI-mau-bao-cao.xlsx'; bytes: Uint8Array } {
    KpiPolicy.assert(actor, 'kpi.submit');
    return kpiExcelTemplate();
  }

  /** File Excel của `mine`: chỉ dữ liệu của người gọi. */
  async mineFile(actor: CurrentUser, range: KpiRange): Promise<{ fileName: string; bytes: Uint8Array }> {
    const kpi = await this.mine(actor, range);
    return { fileName: `KPI-ca-nhan_${range.from}_${range.to}.xlsx`, bytes: buildTableWorkbook(myKpiSheets(kpi)) };
  }

  /** Chỉ dữ liệu của chính người gọi. */
  async mine(actor: CurrentUser, range: KpiRange): Promise<MyKpi> {
    const r = this.deps.kpiReports;
    const [summary, phanLoai, byDay, items, rates] = await Promise.all([
      r.summaryByKenh(actor.id, range),
      r.countByPhanLoai(actor.id, range),
      r.countByDay(actor.id, range),
      r.listMine(actor.id, range),
      this.deps.kpiRates.todayRates(),
    ]);
    const lines = KENH.map((kenh) => {
      const s = summary.find((x) => x.kenh === kenh);
      if (!s) return { kenh, soLuong: 0, donGia: rates[kenh] ?? null, thanhTien: 0 };
      return { kenh, soLuong: s.count, donGia: s.distinctAmounts > 1 ? null : s.amount, thanhTien: s.total };
    });
    const byPhanLoai = Object.fromEntries(PHAN_LOAI.map((p) => [p, 0])) as Record<PhanLoai, number>;
    for (const p of phanLoai) byPhanLoai[p.phanLoai as PhanLoai] = p.count;
    return {
      lines,
      tongSoLuong: lines.reduce((n, l) => n + l.soLuong, 0),
      tongTien: lines.reduce((n, l) => n + l.thanhTien, 0),
      byPhanLoai,
      byDay,
      items: items.map((i) => ({
        createdAt: i.created_at,
        ticket: i.ticket,
        kenh: i.kenh as Kenh,
        phanLoai: i.phan_loai as PhanLoai,
        noiDung: i.noi_dung,
        amount: i.amount,
      })),
    };
  }
}
