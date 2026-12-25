import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { overview } from './fixtures.test-utils';
import { PhanLoaiTable } from './PhanLoaiTable';

const { people, totals } = overview();
const table = () => screen.getByRole('table', { name: 'Ticket theo phân loại' });
const heads = () => within(table()).getAllByRole('columnheader').map((h) => h.textContent);
const names = () => [...table().querySelectorAll('tbody th')].map((th) => th.querySelector('.who')!.textContent);
const sortBy = (name: string) => fireEvent.click(within(table()).getByRole('button', { name }));
const cells = (sel: string) => [...table().querySelectorAll(`${sel} td`)].map((td) => td.textContent);

it('cả phòng: có cột Team, Tổng đứng trước ba phân loại, hàng Tổng ở cuối', () => {
  render(<PhanLoaiTable rows={people} totals={totals} showTeam />);
  expect(screen.getByRole('heading', { name: 'Ticket theo phân loại' })).toBeInTheDocument();
  expect(heads()).toEqual(['Họ tên', 'Team', 'Tổng', 'Hỗ trợ sử dụng', 'Cấu hình phần mềm', 'Lỗi hệ thống, lỗi tích hợp']);
  expect(cells('tbody tr:nth-child(1)')).toEqual(['TaxOnline', '12', '10', '2', '0']);
  expect(cells('tbody tr:nth-child(4)')[0]).toBe('Không thuộc team');
  expect(cells('tfoot tr')).toEqual(['', '27', '18', '6', '3']);
});

it('tab team: không có cột Team', () => {
  render(<PhanLoaiTable rows={people} totals={totals} />);
  expect(heads()).toEqual(['Họ tên', 'Tổng', 'Hỗ trợ sử dụng', 'Cấu hình phần mềm', 'Lỗi hệ thống, lỗi tích hợp']);
  expect(cells('tfoot tr')).toEqual(['27', '18', '6', '3']);
});

it('nhãn Không hoạt động; tên không bấm được; mọi th có scope', () => {
  render(<PhanLoaiTable rows={people} totals={totals} showTeam />);
  const off = within(table()).getByRole('row', { name: /Trần Bình/ });
  expect(off).toHaveClass('off');
  expect(off).toHaveTextContent('Không hoạt động');
  expect(table().querySelector('tbody button')).toBeNull();
  for (const th of table().querySelectorAll('th')) expect(th).toHaveAttribute('scope');
});

it('sắp xếp: chưa bấm giữ thứ tự API; số giảm dần trước, chữ tăng dần trước', () => {
  render(<PhanLoaiTable rows={people} totals={totals} showTeam />);
  expect(names()).toEqual(['Lê Thị An', 'Trần Bình', 'Vũ Cường', 'Phạm Dung']);
  sortBy('Lỗi hệ thống, lỗi tích hợp'); // bằng nhau giữ thứ tự API
  expect(names()).toEqual(['Trần Bình', 'Vũ Cường', 'Phạm Dung', 'Lê Thị An']);
  sortBy('Tổng');
  sortBy('Tổng');
  expect(names()).toEqual(['Phạm Dung', 'Vũ Cường', 'Trần Bình', 'Lê Thị An']);
  sortBy('Team');
  expect(within(table()).getByRole('columnheader', { name: 'Team' })).toHaveAttribute('aria-sort', 'ascending');
  const teams = [...table().querySelectorAll('tbody td.txt')].map((td) => td.textContent!);
  expect(teams).toEqual([...teams].sort((a, b) => a.localeCompare(b, 'vi')));
});

it('không ai có ticket: không hiện gì', () => {
  const { container } = render(<PhanLoaiTable rows={people} totals={{ ...totals, total: 0 }} showTeam />);
  expect(container).toBeEmptyDOMElement();
});
