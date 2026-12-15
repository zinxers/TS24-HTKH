import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { PageHead } from './PageHead';

it('h1, mô tả, số đếm và nút; không có nhãn nhóm phía trên h1', () => {
  const { container } = render(
    <PageHead title="Quản lý tài khoản" desc="Thêm, sửa." count="9 tài khoản">
      <button>Tạo</button>
    </PageHead>,
  );
  expect(container.querySelector('.group-label')).toBeNull();
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Quản lý tài khoản$/);
  expect(screen.getByText('9 tài khoản').parentElement).toHaveTextContent('Thêm, sửa. 9 tài khoản');
  expect(screen.getByRole('button', { name: 'Tạo' })).toBeInTheDocument();
});

it('không có số đếm, không có nút: không vẽ khung thừa', () => {
  const { container } = render(<PageHead title="T" desc="D" count={null} />);
  expect(container.querySelector('.count, .page-actions')).toBeNull();
});

it('tiêu đề tách từ: h1 có tên đầy đủ, mỗi từ một span.w ẩn với trình đọc màn hình', () => {
  render(<PageHead title="Báo cáo KPI" desc="D" />);
  const h1 = screen.getByRole('heading', { level: 1, name: 'Báo cáo KPI' });
  const words = h1.querySelectorAll('span.w');
  expect(words).toHaveLength(3);
  for (const w of words) expect(w).toHaveAttribute('aria-hidden', 'true');
  expect(h1.textContent).toBe('Báo cáo KPI');
});
