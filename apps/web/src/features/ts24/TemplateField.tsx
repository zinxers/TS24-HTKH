import type { ReactNode } from 'react';

type Props = {
  id: string;
  label: string;
  required?: boolean;
  state?: 'auto' | 'manual' | null;
  onReset?: () => void;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
};

/** Một ô của form Template: 3 tầng cố định (nhãn · ô · gợi ý/lỗi) để form không nhảy khi đổi trạng thái hay hiện lỗi. */
export function TemplateField({ id, label, required, state = null, onReset, hint, error, children }: Props) {
  return (
    <div className="ts24-f" style={{ gridTemplateRows: '20px 36px 18px' }}>
      <div className="ts24-f-lb">
        <span>
          <label htmlFor={id}>{label}</label>
          {required && <span className="ts24-req" aria-hidden="true"> *</span>}
        </span>
        {state === 'auto' && <span className="ts24-f-st">tự điền</span>}
        {state === 'manual' && (
          <span className="ts24-f-st man">
            đã sửa tay ·{' '}
            <button type="button" className="text-btn" aria-label={`Khôi phục ${label}`} onClick={onReset}>
              Khôi phục
            </button>
          </span>
        )}
      </div>
      {children}
      {error ? (
        <div className="ts24-f-hint err" role="alert">
          {error}
        </div>
      ) : (
        <div className="ts24-f-hint">{hint}</div>
      )}
    </div>
  );
}
