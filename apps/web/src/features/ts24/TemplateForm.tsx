'use client';

import { useRef, useState } from 'react';
import {
  TS24_AUTO_FIELDS,
  TS24_OPTION_FIELDS,
  ts24AbbrevSchema,
  ts24EffectiveTemplate,
  type Ts24AutoField,
  type Ts24EmailTemplate,
  type Ts24PickField,
  type Ts24Settings,
  type Ts24TemplateKind,
  type Ts24TicketTemplate,
} from '@ts24-htkh/shared';
import { OdooSelect } from './OdooSelect';
import { TemplateField } from './TemplateField';
import { DraftRowsSection, FetchField, LogNoteSection, TitleSection } from './TemplateSections';

export type TemplateDraft = Ts24TicketTemplate | Ts24EmailTemplate;

/** Đúng thứ tự form ticket của Odoo; nhãn giữ nguyên tiếng Anh. */
const FIELDS: [Ts24PickField, string, string?][] = [
  ['ticketType', 'Ticket Type'],
  ['team', 'Team'],
  ['teamHead', 'Team Head', 'Luôn là Trưởng phòng'],
  ['user', 'Assigned User', 'Luôn là chính bạn'],
  ['subject', 'Ticket Subject Type', 'Theo team của bạn'],
  ['category', 'Category'],
  ['subCategory', 'Sub Category'],
  ['tag', 'Tags'],
];
const REQUIRED: Partial<Record<Ts24PickField, string>> = {
  ticketType: 'Vui lòng chọn Ticket Type',
  team: 'Vui lòng chọn Team',
  tag: 'Vui lòng chọn Tags',
};

/** Ticket Type của Ticket không tự điền; Tên viết tắt chỉ có ở Ticket. */
const isAuto = (kind: Ts24TemplateKind, f: string): f is Ts24AutoField =>
  TS24_AUTO_FIELDS.includes(f as Ts24AutoField) && !(kind === 'ticket' && f === 'ticketType') && !(kind === 'email' && f === 'abbrev');

const derive = (kind: Ts24TemplateKind, saved: TemplateDraft | null, auto: Ts24Settings['auto']): TemplateDraft =>
  kind === 'ticket'
    ? ts24EffectiveTemplate('ticket', saved as Ts24TicketTemplate | null, auto)
    : ts24EffectiveTemplate('email', saved as Ts24EmailTemplate | null, auto);

/** Giá trị form từ Template đã lưu (hoặc giá trị tự điền khi chưa lưu). Màn cha dùng để khởi tạo, Hủy và so `dirty`. */
export const templateDraft = (kind: Ts24TemplateKind, settings: Ts24Settings) => derive(kind, settings.templates[kind], settings.auto);

interface Props {
  kind: Ts24TemplateKind;
  settings: Ts24Settings;
  value: TemplateDraft;
  onChange: (v: TemplateDraft) => void;
  onSave: (v: TemplateDraft) => void;
  /** Hết phiên TS24 khi đọc (danh sách, Lấy thông tin); trả `true` khi đã đăng nhập lại thì tự đọc lại. */
  onAuthLost: () => Promise<boolean>;
}

export function TemplateForm({ kind, settings, value, onChange, onSave, onAuthLost }: Props) {
  const { auto } = settings;
  const [errors, setErrors] = useState<Partial<Record<Ts24PickField | 'abbrev', string>>>({});
  // Lấy thông tin trả về sau khi người dùng có thể đã sửa ô khác: áp lên giá trị mới nhất.
  const latest = useRef(value);
  latest.current = value;
  const t = value as Ts24TicketTemplate;
  const stateOf = (f: string) => (isAuto(kind, f) ? (value.manual.includes(f) ? 'manual' : 'auto') : null);

  const update = (patch: Partial<Ts24TicketTemplate>) => {
    const base = latest.current;
    const manual = [...base.manual];
    for (const k of Object.keys(patch)) if (isAuto(kind, k) && !manual.includes(k)) manual.push(k);
    onChange({ ...base, ...patch, manual } as TemplateDraft);
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
  };
  const replace = (v: TemplateDraft) => {
    onChange(v);
    setErrors({});
  };
  const reset = (f: Ts24AutoField) => replace(derive(kind, { ...value, manual: value.manual.filter((m) => m !== f) }, auto));
  const save = () => {
    const errs: Partial<Record<Ts24PickField | 'abbrev', string>> = Object.fromEntries(Object.entries(REQUIRED).filter(([f]) => !value[f as Ts24PickField]));
    const abbrev = kind === 'ticket' && ts24AbbrevSchema.safeParse(t.abbrev).error;
    if (abbrev) errs.abbrev = abbrev.issues[0]?.message;
    setErrors(errs);
    if (Object.keys(errs).length === 0) onSave(value);
  };

  return (
    <div className="ts24-form">
      <FetchField
        id={`ts24-fetch-${kind}`}
        onAuthLost={onAuthLost}
        onInfo={(info) => update(Object.fromEntries(TS24_OPTION_FIELDS.map((f) => [f, info[f] ?? null])))}
      />
      {kind === 'ticket' && <TitleSection t={t} set={update} abbrevState={stateOf('abbrev') ?? 'auto'} abbrevError={errors.abbrev} onResetAbbrev={() => reset('abbrev')} />}
      <h3 className="ts24-sec">Thông tin ticket trên TS24</h3>
      <div className="ts24-grid">
        {FIELDS.map(([f, label, hint]) =>
          f === 'teamHead' || f === 'user' ? (
            <TemplateField key={f} id={`ts24-${f}`} label={label} hint={hint}>
              <output id={`ts24-${f}`} className="ts24-ro">
                {value[f]?.name ?? '—'}
              </output>
            </TemplateField>
          ) : (
            <TemplateField
              key={f}
              id={`ts24-${f}`}
              label={label}
              required={f in REQUIRED}
              state={stateOf(f)}
              onReset={() => reset(f)}
              hint={hint}
              error={errors[f]}
            >
              <OdooSelect id={`ts24-${f}`} field={f} value={value[f]} invalid={!!errors[f]} onChange={(v) => update({ [f]: v })} onAuthLost={onAuthLost} />
            </TemplateField>
          ),
        )}
      </div>
      {kind === 'ticket' ? (
        <>
          <DraftRowsSection t={t} />
          <LogNoteSection t={t} set={update} />
        </>
      ) : (
        <p className="ts24-note">Mỗi email tạo 1 ticket và thêm 1 dòng nháp (kênh hoàn thành theo Ticket Type) vào Báo cáo. Không có log note.</p>
      )}
      <div className="ts24-foot">
        <button type="button" className="btn btn-secondary" onClick={() => replace(derive(kind, { ...value, manual: [] }, auto))}>
          Khôi phục giá trị tự điền
        </button>
        <span className="ts24-foot-r">
          <button type="button" className="btn btn-secondary" onClick={() => replace(templateDraft(kind, settings))}>
            Hủy
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            Lưu template
          </button>
        </span>
      </div>
    </div>
  );
}
