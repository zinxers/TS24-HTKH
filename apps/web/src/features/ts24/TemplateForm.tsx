'use client';

import { useState, type ReactNode } from 'react';
import {
  TS24_AUTO_FIELDS,
  TS24_LOG_NOTE_DEFAULT,
  ts24EffectiveTemplate,
  ts24Title,
  type Ts24AutoField,
  type Ts24EmailTemplate,
  type Ts24Pick,
  type Ts24PickField,
  type Ts24Settings,
  type Ts24TemplateKind,
  type Ts24TicketTemplate,
} from '@ts24-htkh/shared';
import { PickBox } from './PickBox';

type Draft = Ts24TicketTemplate | Ts24EmailTemplate;

const FIELDS: [Ts24PickField, string][] = [
  ['ticketType', 'Ticket Type'],
  ['tag', 'Tags'],
  ['team', 'Team'],
  ['teamHead', 'Team Head'],
  ['user', 'Người phụ trách'],
  ['subject', 'Subject Type'],
  ['category', 'Category'],
  ['subCategory', 'Sub Category'],
];
const REQUIRED: Ts24PickField[] = ['ticketType', 'tag', 'team'];

/** Ticket Type của Ticket không tự điền; Tên viết tắt chỉ có ở Ticket. */
const isAuto = (kind: Ts24TemplateKind, f: Ts24AutoField) =>
  TS24_AUTO_FIELDS.includes(f) && !(kind === 'ticket' && f === 'ticketType') && !(kind === 'email' && f === 'abbrev');

const derive = (kind: Ts24TemplateKind, saved: Draft | null, auto: Ts24Settings['auto']): Draft =>
  kind === 'ticket'
    ? ts24EffectiveTemplate('ticket', saved as Ts24TicketTemplate | null, auto)
    : ts24EffectiveTemplate('email', saved as Ts24EmailTemplate | null, auto);

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()).replaceAll('-', '');

interface Props {
  kind: Ts24TemplateKind;
  settings: Ts24Settings;
  onSave: (t: Draft) => void;
  onAuthLost: () => void;
}

export function TemplateForm({ kind, settings, onSave, onAuthLost }: Props) {
  const { auto } = settings;
  const [d, setD] = useState<Draft>(() => derive(kind, settings.templates[kind], auto));
  const t = d as Ts24TicketTemplate;

  const markManual = (f: Ts24AutoField) => (isAuto(kind, f) && !d.manual.includes(f) ? [...d.manual, f] : d.manual);
  const reset = (f: Ts24AutoField) => setD(derive(kind, { ...d, manual: d.manual.filter((m) => m !== f) } as Draft, auto));
  const setPick = (f: Ts24PickField, v: Ts24Pick | null) => setD({ ...d, [f]: v, manual: markManual(f) });

  const row = (f: Ts24AutoField | null, id: string, label: string, control: ReactNode, required = false) => {
    const auto_ = f !== null && isAuto(kind, f);
    const manual = f !== null && d.manual.includes(f);
    return (
      <div className="ts24-row" key={id}>
        <label htmlFor={id}>
          {label}
          {required && <span aria-hidden="true"> *</span>}
        </label>
        {auto_ && !manual && <span className="tag">(tự điền)</span>}
        {control}
        {auto_ && manual && (
          <button type="button" className="text-btn" onClick={() => reset(f)}>
            Dùng giá trị tự điền
          </button>
        )}
      </div>
    );
  };

  return (
    <>
      <div className="ts24-grid">
        {FIELDS.map(([f, label]) =>
          row(
            f,
            `ts24-${f}`,
            label,
            <PickBox
              id={`ts24-${f}`}
              field={f}
              value={d[f]}
              options={f === 'ticketType' ? settings.ticketTypes : f === 'tag' ? settings.tags : undefined}
              onChange={(v) => setPick(f, v)}
              onAuthLost={onAuthLost}
            />,
            REQUIRED.includes(f),
          ),
        )}
        {kind === 'ticket' && (
          <>
            {row(
              null,
              'ts24-kenh',
              'Kênh mặc định',
              <select id="ts24-kenh" value={t.kenhCode} onChange={(e) => setD({ ...t, kenhCode: e.target.value as 'C' | 'PI' })}>
                <option value="C">C</option>
                <option value="PI">PI</option>
              </select>,
            )}
            {row(
              'abbrev',
              'ts24-abbrev',
              'Tên viết tắt',
              <input
                id="ts24-abbrev"
                value={t.abbrev}
                onChange={(e) => setD({ ...t, abbrev: e.target.value.toUpperCase(), manual: markManual('abbrev') })}
              />,
            )}
            {row(null, 'ts24-nhom', 'Nhóm', <input id="ts24-nhom" value={t.nhom} onChange={(e) => setD({ ...t, nhom: e.target.value })} />)}
          </>
        )}
      </div>
      {kind === 'ticket' && (
        <>
          <p className="ts24-preview">
            Xem trước tiêu đề: <code>{ts24Title(t.kenhCode, t.abbrev, '<MST>', today())}</code>
          </p>
          <div className="ts24-row">
            <label htmlFor="ts24-lognote">Mẫu log note</label>
            <textarea id="ts24-lognote" value={t.logNote} onChange={(e) => setD({ ...t, logNote: e.target.value })} />
          </div>
        </>
      )}
      <div className="ts24-actions">
        {kind === 'ticket' && (
          <button type="button" className="btn btn-secondary" onClick={() => setD({ ...t, logNote: TS24_LOG_NOTE_DEFAULT })}>
            Dùng mẫu log note chuẩn
          </button>
        )}
        <button type="button" className="btn btn-primary" onClick={() => onSave(d)}>
          Lưu
        </button>
      </div>
    </>
  );
}
