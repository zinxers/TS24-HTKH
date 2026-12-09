'use client';

import { useState } from 'react';
import type { Ts24EmailTemplate, Ts24Settings, Ts24TemplateKind, Ts24TicketTemplate } from '@ts24-htkh/shared';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { apiClient } from '../../lib/api-client';
import { useConfirmAction } from '../accounts/useConfirmAction';
import { TemplateForm, templateDraft } from './TemplateForm';

const TABS: [Ts24TemplateKind, string][] = [
  ['ticket', 'Ticket'],
  ['email', 'Email thông báo'],
];

interface Props {
  settings: Ts24Settings;
  onSaved: (kind: Ts24TemplateKind, t: Ts24TicketTemplate | Ts24EmailTemplate) => void;
  onAuthLost: () => void;
}

export function TemplateCard({ settings, onSaved, onAuthLost }: Props) {
  const [kind, setKind] = useState<Ts24TemplateKind>('ticket');
  const [value, setValue] = useState(() => templateDraft('ticket', settings));
  const action = useConfirmAction(onAuthLost);

  return (
    <section className="ts24-card" aria-labelledby="ts24-tpl">
      <h2 id="ts24-tpl">Template của tôi</h2>
      <div className="tabs" role="tablist" aria-label="Loại Template">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            className="chip"
            aria-selected={k === kind}
            onClick={() => {
              setKind(k);
              setValue(templateDraft(k, settings));
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {action.error && <p role="alert" className="banner-error">{action.error}</p>}
      <TemplateForm
        key={kind}
        kind={kind}
        settings={settings}
        value={value}
        onChange={setValue}
        onAuthLost={onAuthLost}
        onSave={(tpl) =>
          action.ask({
            title: 'Lưu Template?',
            message: `Template ${kind === 'ticket' ? 'Ticket' : 'Email thông báo'} sẽ được dùng cho các ticket tạo sau.`,
            confirmLabel: 'Lưu',
            run: async () => onSaved(kind, await apiClient.ts24.saveTemplate(kind, tpl)),
          })
        }
      />
      <ConfirmDialog {...action.dialogProps} />
    </section>
  );
}
