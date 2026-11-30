import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { PageHead } from './PageHead';

it('nhãn nhóm, h1, mô tả, số đếm và nút', () => {
  render(
    <PageHead group="Quản trị" title="Quản lý tài khoản" desc="Thêm, sửa." count="9 tài khoản">
      <button>Tạo</button>
    </PageHead>,
  );
  expect(screen.getByText('Quản trị')).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Quản lý tài khoản$/);
  expect(screen.getByText('9 tài khoản').parentElement).toHaveTextContent('Thêm, sửa. 9 tài khoản');
  expect(screen.getByRole('button', { name: 'Tạo' })).toBeInTheDocument();
});

it('không có số đếm, không có nút: không vẽ khung thừa', () => {
  const { container } = render(<PageHead group="KPI" title="T" desc="D" count={null} />);
  expect(container.querySelector('.count, .page-actions')).toBeNull();
});
