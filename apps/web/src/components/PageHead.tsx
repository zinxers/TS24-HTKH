import type { ReactNode } from 'react';

interface Props {
  group: string;
  title: string;
  desc: string;
  /** Số đếm hoặc trạng thái, đứng sau câu mô tả. */
  count?: ReactNode;
  /** Nút bên phải. */
  children?: ReactNode;
}

/** Tiêu đề chung của các màn hình: nhãn nhóm, h1 (duy nhất trong trang), mô tả một dòng. */
export function PageHead({ group, title, desc, count, children }: Props) {
  return (
    <div className="page-head">
      <div>
        <p className="group-label">{group}</p>
        <h1>{title}</h1>
        <p className="desc">
          {desc} {count && <span className="count">{count}</span>}
        </p>
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}
