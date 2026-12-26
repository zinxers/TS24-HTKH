// Chữ cố định, cột và mã style của sheet 1 trong mẫu danh-gia-nhan-vien.xlsx (chữ lấy nguyên văn mẫu gốc).
import type { Role, ScoreKey } from '@ts24-htkh/shared';

/** Cột của từng điểm; xen giữa là cột điểm nhóm G, K, O. */
export const SCORE_COL: Record<ScoreKey, string> = {
  csat: 'E',
  qa: 'F',
  sla: 'H',
  solved: 'I',
  reopen: 'J',
  tagging: 'L',
  notes: 'M',
  discipline: 'N',
};
export const GROUP_COL = ['G', 'K', 'O'] as const;

export const ROLE_TEXT: Record<Role, string> = { head: 'Trưởng phòng', manager: 'Phó Trưởng phòng', staff: 'Nhân viên' };

// Mã style cột A→R của từng loại dòng người.
export const HEAD_STYLE = [10, 11, 12, 13, 16, 16, 17, 16, 16, 16, 20, 16, 16, 16, 21, 22, 23, 24];
export const MANAGER_STYLE = [29, 30, 12, 13, 31, 31, 32, 33, 33, 33, 34, 35, 35, 36, 37, 38, 38, 24];
export const STAFF_STYLE = [29, 30, 13, 13, 39, 39, 32, 40, 40, 40, 34, 36, 36, 36, 37, 41, 41, 24];

/** Tiêu đề nhóm: cột đầu, cột cuối, chữ. */
export const GROUP_HEADERS: [number, number, string][] = [
  [0, 3, 'THÔNG TIN NHÂN VIÊN'],
  [4, 6, 'GROUP 1: CHẤT LƯỢNG HỖ TRỢ (40%)'],
  [7, 10, 'GROUP 2: NĂNG SUẤT & TIẾN ĐỘ (35%)'],
  [11, 14, 'GROUP 3: QUẢN LÝ TICKET & TUÂN THỦ QUY TRÌNH (25%)\nQUẢN TRỊ ĐỘI NGŨ & ĐÓNG GÓP CẢI TIẾN (QL 25%)'],
  [15, 17, 'KẾT QUẢ CHUNG'],
];
export const GROUP_HEADER_STYLE = [63, 64, 64, 65, 66, 64, 65, 67, 64, 64, 65, 68, 64, 64, 65, 69, 64, 70];
export const HEADERS = [
  'STT',
  'Mã NV',
  'Họ và Tên',
  'Chức vụ',
  'CSAT Cá nhân\n(Tối đa 20đ)',
  'QA Ticket Audit\n(Tối đa 20đ)',
  'Điểm Group 1\n(Tối đa 40đ)',
  'Tuân thủ SLA\n(Tối đa 15đ)',
  'Sản lượng Solved\n(Tối đa 10đ)',
  'Tỷ lệ Re-open\n(Tối đa 10đ)',
  'Điểm Group 2\n(Tối đa 35đ)',
  'Chuẩn hóa Helpdesk\n(Tối đa 10đ)',
  'Chất lượng Ghi chú\n(Tối đa 10đ)',
  'Kỷ luật & Quy trình, Quản trị (QL)\n(Tối đa 5đ)',
  'Điểm Group 3\n(Tối đa 25đ)',
  'TỔNG ĐIỂM\n(Tối đa 100đ)',
  'XẾP LOẠI',
  'YÊU CẦU MINH CHỨNG VÀ CÔNG VIỆC',
];
export const HEADER_STYLE = [2, 3, 3, 3, 5, 5, 5, 7, 7, 7, 7, 8, 8, 8, 8, 3, 3, 9];

export const RULE_HEADERS = ['Xếp loại', 'Khung điểm', 'Mô tả chất lượng', 'Tiêu chí đánh giá'];
/** Chiều cao, style cột C, chữ A–D. */
export const RULES: [number, number, string[]][] = [
  [
    89.25,
    52,
    [
      'Loại A',
      '85 – 100 điểm',
      'Đóng góp nổi bật',
      '• Đáp ứng vượt mức hoặc hoàn thành xuất sắc các chỉ tiêu. Hỗ trợ thêm các CV khác ngoài CV chính của phòng.\n• Khối lượng công việc đầy đủ hoặc tăng, hoàn thành tốt, có đóng góp vượt yêu cầu hoặc tạo giá trị đặc biệt.\n• Làm chủ quy trình, hỗ trợ tốt cho đồng đội.\n• Quyền lợi: khen thưởng.',
    ],
  ],
  [
    69,
    55,
    [
      'Loại B',
      '70 – 84 điểm',
      'Hoàn thành yêu cầu',
      '• Khối lượng công việc ổn định hoặc giảm nhẹ nhưng công suất vẫn phù hợp; hoàn thành đầy đủ, đúng tiến độ, chất lượng.\n• Mức độ tuân thủ quy trình và chất lượng ở mức ổn định.\n• Quyền lợi:',
    ],
  ],
  [
    69,
    55,
    [
      'Loại C',
      '70 – 84 điểm',
      'Dư công suất',
      '• Khối lượng công việc giảm do công ty giảm nhu cầu, không có đủ đầu việc phù hợp; vẫn hoàn thành nhiệm vụ được giao.\n• Mức độ tuân thủ quy trình và chất lượng ở mức ổn định.\n• Quyền lợi:',
    ],
  ],
  [
    69,
    55,
    [
      'Loại D',
      '< 70 điểm',
      'Chưa đạt yêu cầu',
      '• Có công việc phù hợp được giao nhưng kết quả, chất lượng hoặc tiến độ chưa đáp ứng.\n• CSAT hoặc điểm QA dưới mức tiêu chuẩn.\n• Hành động: Quản lý đào tạo lại, lập kế hoạch cải thiện (PIP) trong 30 ngày.',
    ],
  ],
];

/** Kiểm tra dữ liệu nhập: điểm tối đa → các khối cột cùng mức. */
export const VALIDATIONS: { max: number; prompt: string; blocks: [string, string][] }[] = [
  { max: 20, prompt: '0 - 20 - Đánh giá từ 0 đến 20 điểm.', blocks: [['E', 'F']] },
  { max: 15, prompt: '0 - 15 - Đánh giá từ 0 đến 15 điểm.', blocks: [['H', 'H']] },
  { max: 10, prompt: '0 - 10 - Đánh giá từ 0 đến 10 điểm.', blocks: [['I', 'J'], ['L', 'M']] },
  { max: 5, prompt: '0 - 5 - Đánh giá từ 0 đến 5 điểm.', blocks: [['N', 'N']] },
];
