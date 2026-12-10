import Link from 'next/link';
import type { Ts24EmailTemplate, Ts24TemplateKind } from '@ts24-htkh/shared';

/** Dải tóm tắt Template (Tạo từ ảnh, Email, Ticket thủ công); nhãn giữ tiếng Anh như Odoo. */
export function TemplateSummary({ kind, template }: { kind: Ts24TemplateKind; template: Ts24EmailTemplate | null }) {
  const t = template;
  const cat = [t?.category?.name, t?.subCategory?.name].filter(Boolean).join(' / ');
  const rest = [t?.subject?.name, cat].filter(Boolean);
  return (
    <p className="muted ts24-template-strip">
      <span>
        Template {kind === 'ticket' ? 'Ticket' : 'Email'}: Team <b>{t?.team?.name ?? '—'}</b> · Team Head{' '}
        <b>{t?.teamHead?.name ?? '—'}</b> · Assigned User <b>{t?.user?.name ?? '—'}</b>
        {rest.map((s) => ` · ${s}`).join('')}
      </span>{' '}
      <Link href={`/ts24/settings?tab=${kind}`}>Sửa template</Link>
    </p>
  );
}
