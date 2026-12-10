// Quy tắc thuần cho Template TS24 (chuyển từ Pure.js và Ts24.js của HTKH-KPI).

export type Ts24Pick = { id: number; name: string };
export type Ts24PickField =
  | 'ticketType'
  | 'tag'
  | 'team'
  | 'teamHead'
  | 'user'
  | 'subject'
  | 'category'
  | 'subCategory';
export type Ts24AutoField =
  | 'abbrev'
  | 'teamHead'
  | 'user'
  | 'team'
  | 'subject'
  | 'category'
  | 'subCategory'
  | 'tag'
  | 'ticketType';
export type Ts24TemplateKind = 'ticket' | 'email';
export type Ts24EmailTemplate = Record<Ts24PickField, Ts24Pick | null> & { manual: Ts24AutoField[] };
export type Ts24TicketTemplate = Ts24EmailTemplate & {
  kenhCode: 'C' | 'PI';
  abbrev: string;
  nhom: string;
  logNote: string;
};
export type Ts24Auto = Partial<Record<Ts24PickField, Ts24Pick | null>> & {
  abbrev: string;
  emailTicketType: Ts24Pick | null;
};
export type Ts24Settings = {
  auto: Ts24Auto;
  templates: { ticket: Ts24TicketTemplate | null; email: Ts24EmailTemplate | null };
};
export type Ts24OptionField = 'ticketType' | 'team' | 'subject' | 'category' | 'subCategory' | 'tag';
export const TS24_OPTION_FIELDS: readonly Ts24OptionField[] = ['ticketType', 'team', 'subject', 'category', 'subCategory', 'tag'];
export const TS24_OPTIONS_MAX = 500;
export type Ts24Status = {
  reachable: boolean;
  latencyMs: number | null;
  loggedIn: boolean;
  odooLogin: string | null;
  odooName: string | null;
  checkedAt: string | null;
};

export const TS24_PICK_FIELDS: readonly Ts24PickField[] = [
  'ticketType',
  'tag',
  'team',
  'teamHead',
  'user',
  'subject',
  'category',
  'subCategory',
];
export const TS24_AUTO_FIELDS: readonly Ts24AutoField[] = [
  'abbrev',
  'teamHead',
  'user',
  'team',
  'subject',
  'category',
  'subCategory',
  'tag',
  'ticketType',
];

export const TS24_TEMPLATE_NAMES = {
  team: 'Hỗ trợ kỹ thuật',
  category: 'Hỗ trợ',
  subCategory: 'Hỗ trợ kỹ thuật',
  tag: 'Hỗ trợ sử dụng',
  emailTicketType: 'Email HT (1500)',
} as const;

export const TS24_LOG_NOTE_DEFAULT = [
  'Nội dung cần hỗ trợ: {noiDung}',
  'Nhân viên gửi thông tin: {hoTen}',
  'Thời gian tiếp nhận: {tiepNhan}',
  'Nhóm: {nhom}',
  'Hình thức hỗ trợ: {hinhThuc}',
  'Nội dung đã hỗ trợ: {noiDung}',
  'Thời gian hoàn tất: {hoanTat}',
].join('\n');

export const TS24_PICK_MODELS: Record<Ts24PickField, string> = {
  ticketType: 'helpdesk.ticket.type',
  tag: 'helpdesk.tags',
  team: 'helpdesk.team',
  teamHead: 'res.users',
  user: 'res.users',
  subject: 'helpdesk.sub.type',
  category: 'helpdesk.category',
  subCategory: 'helpdesk.subcategory',
};

const SUBJECTS: Record<string, string> = {
  TaxOnline: 'TaxOnline | Thuế điện tử',
  iBHXH: 'iBHXH | Bảo hiểm xã hội điện tử',
  iXHD: 'iXHD | Hóa đơn điện tử',
};

export function ts24Abbrev(fullName: string): string {
  const words = fullName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[Đđ]/g, 'D')
    .split(/\s+/)
    .filter(Boolean);
  return words.map((w, i) => (i < words.length - 1 ? w.charAt(0) : w)).join('').toUpperCase();
}

export function ts24Title(kenhCode: 'C' | 'PI', abbrev: string, mst: string, dateKey: string): string {
  return `[HT-${kenhCode}]-${abbrev}-${mst}-${dateKey}`;
}

export function ts24SubjectForTeam(shortName: string | null): string {
  return (shortName && Object.hasOwn(SUBJECTS, shortName) && SUBJECTS[shortName]) || '';
}

export function ts24EffectiveTemplate(kind: 'ticket', saved: Ts24TicketTemplate | null, auto: Ts24Auto): Ts24TicketTemplate;
export function ts24EffectiveTemplate(kind: 'email', saved: Ts24EmailTemplate | null, auto: Ts24Auto): Ts24EmailTemplate;
export function ts24EffectiveTemplate(
  kind: Ts24TemplateKind,
  saved: Ts24TicketTemplate | Ts24EmailTemplate | null,
  auto: Ts24Auto,
): Ts24TicketTemplate | Ts24EmailTemplate {
  const email = kind === 'email';
  const manual = saved?.manual ?? [];
  const pick = (f: Ts24PickField): Ts24Pick | null => {
    const fromAuto = f === 'ticketType' ? (email ? auto.emailTicketType : null) : (auto[f] ?? null);
    // ticket: ticketType không tự điền, lấy giá trị đã lưu
    if (!email && f === 'ticketType') return saved?.ticketType ?? null;
    return saved && manual.includes(f) ? saved[f] : fromAuto;
  };
  const base = Object.fromEntries(TS24_PICK_FIELDS.map((f) => [f, pick(f)])) as Record<Ts24PickField, Ts24Pick | null>;
  if (email) return { ...base, manual: [...manual] };
  const t = saved as Ts24TicketTemplate | null;
  return {
    ...base,
    manual: [...manual],
    kenhCode: t?.kenhCode ?? 'C',
    abbrev: t && manual.includes('abbrev') ? t.abbrev : auto.abbrev,
    nhom: t?.nhom ?? '',
    logNote: t?.logNote ?? TS24_LOG_NOTE_DEFAULT,
  };
}
