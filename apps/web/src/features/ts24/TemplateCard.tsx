'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type KeyboardEvent } from 'react';
import type { Ts24EmailTemplate, Ts24Settings, Ts24TemplateKind, Ts24TicketTemplate } from '@ts24-htkh/shared';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { apiClient } from '../../lib/api-client';
import { useCurrentUser } from '../../lib/current-user';
import { useConfirmAction } from '../../components/useConfirmAction';
import { TemplateForm, templateDraft } from './TemplateForm';
import { isTs24Auth } from './ts24-errors';
import { useLeaveGuard } from './useLeaveGuard';

const TABS: [Ts24TemplateKind, string][] = [
  ['ticket', 'Ticket'],
  ['email', 'Email thông báo'],
];
const LABEL = { ticket: 'Ticket', email: 'Email thông báo' } as const;

interface Props {
  settings: Ts24Settings;
  initialTab?: Ts24TemplateKind;
  onSaved: (kind: Ts24TemplateKind, t: Ts24TicketTemplate | Ts24EmailTemplate) => void;
  /** Mất phiên web (401). */
  onAuthLost: () => void;
  /** Hết phiên TS24: mở hộp đăng nhập, giữ thay đổi đang sửa; `true` khi đã đăng nhập lại. */
  onTs24Auth: () => Promise<boolean>;
}

export function TemplateCard({ settings, initialTab = 'ticket', onSaved, onAuthLost, onTs24Auth }: Props) {
  const router = useRouter();
  const { setNotice } = useCurrentUser();
  const [kind, setKind] = useState<Ts24TemplateKind>(initialTab);
  const [value, setValue] = useState(() => templateDraft(initialTab, settings));
  const [nextTab, setNextTab] = useState<Ts24TemplateKind | null>(null);
  const action = useConfirmAction(onAuthLost);
  const tabRefs = useRef<Partial<Record<Ts24TemplateKind, HTMLButtonElement | null>>>({});

  const saved = templateDraft(kind, settings);
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  const guard = useLeaveGuard(dirty);

  function open(k: Ts24TemplateKind) {
    setKind(k);
    setValue(templateDraft(k, settings));
    router.replace(`?tab=${k}`);
    tabRefs.current[k]?.focus();
  }
  function go(k: Ts24TemplateKind) {
    if (k === kind) return;
    if (dirty) setNextTab(k);
    else open(k);
  }
  function onKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    go(kind === 'ticket' ? 'email' : 'ticket');
  }

  return (
    <section className="ts24-card" aria-labelledby="ts24-tpl">
      <h2 id="ts24-tpl">Template của tôi</h2>
      <div className="tabs" role="tablist" aria-label="Loại Template" onKeyDown={onKey}>
        {TABS.map(([k, label]) => (
          <button
            key={k}
            ref={(el) => {
              tabRefs.current[k] = el;
            }}
            id={`ts24-tab-${k}`}
            type="button"
            role="tab"
            className="chip"
            aria-selected={k === kind}
            aria-controls="ts24-tabpanel"
            tabIndex={k === kind ? 0 : -1}
            onClick={() => go(k)}
          >
            {label}
          </button>
        ))}
      </div>
      {action.error && <p role="alert" className="banner-error">{action.error}</p>}
      <div id="ts24-tabpanel" role="tabpanel" aria-labelledby={`ts24-tab-${kind}`}>
        <TemplateForm
          key={kind}
          kind={kind}
          settings={settings}
          value={value}
          onChange={setValue}
          onAuthLost={onTs24Auth}
          onSave={(tpl) =>
            action.ask({
              title: 'Lưu template',
              message: `Template ${LABEL[kind]} sẽ được dùng cho các ticket tạo sau.`,
              confirmLabel: 'Lưu template',
              run: async () => {
                const t = await apiClient.ts24.saveTemplate(kind, tpl).catch((e: unknown) => {
                  if (isTs24Auth(e)) return null;
                  throw e;
                });
                // Lệnh ghi: không tự gửi lại; đăng nhập xong người dùng bấm Lưu lần nữa.
                if (!t) return void onTs24Auth();
                onSaved(kind, t);
                setValue(templateDraft(kind, { ...settings, templates: { ...settings.templates, [kind]: t } }));
                setNotice(`Đã lưu Template ${LABEL[kind]}`);
              },
            })
          }
        />
      </div>
      <ConfirmDialog {...action.dialogProps} />
      <ConfirmDialog
        open={nextTab !== null}
        title="Bỏ thay đổi chưa lưu?"
        message={`Các thay đổi ở Template ${LABEL[kind]} sẽ mất.`}
        confirmLabel="Bỏ thay đổi"
        danger
        onCancel={() => setNextTab(null)}
        onConfirm={() => {
          if (nextTab) open(nextTab);
          setNextTab(null);
        }}
      />
      <ConfirmDialog
        open={guard.href !== null}
        title="Bỏ thay đổi chưa lưu?"
        message="Rời trang sẽ mất các thay đổi Template chưa lưu."
        confirmLabel="Rời trang"
        danger
        onCancel={guard.stay}
        onConfirm={guard.leave}
      />
    </section>
  );
}
