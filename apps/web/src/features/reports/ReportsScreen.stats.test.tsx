import type { CurrentUser } from '@ts24-htkh/shared';
import { DEPT_SCOPE } from '@ts24-htkh/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi, type MockInstance } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import { TEAMS, preview, scopeNote } from './fixtures.test-utils';
import { ReportsScreen } from './ReportsScreen';

const router = vi.hoisted(() => ({ push: vi.fn() })); // cố định như router thật
vi.mock('next/navigation', () => ({ useRouter: () => router }));

type Fields = Record<string, string>;
const HEAD: CurrentUser = { id: 'h', email: 'truong.phong@example.com', fullName: 'Trưởng Phòng', role: 'head', teamId: null, avatarKey: null };
const MANAGER: CurrentUser = { id: 'm2', email: 'quan.ly.2@example.com', fullName: 'Quản Lý Hai', role: 'manager', teamId: TEAMS[1]!.id, avatarKey: null };
const DEPT = { sla: 'cũ', mttr: 'cũ', ceo: 'giữ' };

const scopes = (dept: Fields, t1: Fields, t2: Fields, t3: Fields, version = 3) => [
  scopeNote(DEPT_SCOPE, { version, fields: dept }),
  ...[t1, t2, t3].map((fields, i) => scopeNote(TEAMS[i]!.id, { fields })),
];
let load: MockInstance<typeof apiClient.reports.preview>;
const loads = (s: ReturnType<typeof scopes>) => load.mockImplementation(async (type, start) => preview(type, start, { scopes: s }));

const confirmDialog = () => screen.getAllByRole('dialog').at(-1)!;
const sla = () => screen.getByLabelText('SLA đạt');
const mttr = () => screen.getByLabelText('MTTR', { selector: 'input' });
const button = () => screen.queryByRole('button', { name: 'Thống kê' });
const asHead = async () => {
  renderWithUser(<ReportsScreen />, HEAD);
  await screen.findByRole('table', { name: 'Số liệu theo team' });
};
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
const run = async () => {
  fireEvent.click(button()!);
  fireEvent.click(within(confirmDialog()).getByRole('button', { name: 'Thống kê' }));
  await closed();
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-23T03:00:00Z'));
  load = vi.spyOn(apiClient.reports, 'preview');
  loads(scopes(DEPT, {}, {}, {}));
});
afterEach(() => vi.useRealTimers());

it('mở trang hiện bản lưu cuối; bấm nút hỏi trước, Hủy thì không đổi', async () => {
  loads(scopes(DEPT, { sla: '98%' }, {}, {}));
  await asHead();
  expect(sla()).toHaveValue('cũ');
  fireEvent.click(button()!);
  const ask = screen.getByRole('dialog', { name: 'Thống kê từ 3 team?' });
  expect(ask).toHaveTextContent('Các ô mục I của Cả phòng sẽ được thay bằng số liệu đã lưu của 3 team. Bấm Lưu sau đó mới ghi lại.');
  fireEvent.click(within(ask).getByRole('button', { name: 'Hủy' }));
  expect(sla()).toHaveValue('cũ');
  expect(load).toHaveBeenCalledTimes(1);
});

it('dùng bản team vừa lưu, không tự lưu; Lưu gửi giá trị mới và version mới', async () => {
  const save = vi.spyOn(apiClient.reports, 'saveNotes').mockResolvedValue({ scopes: scopes(DEPT, {}, {}, {}, 5) });
  await asHead();
  loads(
    scopes(DEPT, { sla: '98%', mttr: '0.2h', backlog: '5' }, { sla: '99%', mttr: '0.22h', backlog: '3' }, { sla: '99%', mttr: '0.21h', backlog: '2' }, 4),
  );
  await run();
  expect(sla()).toHaveValue('98.67%');
  expect(mttr()).toHaveValue('0.21h');
  expect(screen.getByLabelText('Backlog cuối tuần')).toHaveValue('TaxOnline: 5; iBHXH: 3; iXHD: 2');
  expect(screen.getByLabelText('Hỗ trợ cần từ CEO (nếu có)')).toHaveValue('giữ');
  expect(screen.getByRole('status')).toHaveTextContent('Đã điền mục I từ dữ liệu đã lưu của 3 team. Kiểm tra rồi bấm Lưu.');
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
  fireEvent.click(within(confirmDialog()).getByRole('button', { name: 'Lưu' }));
  await closed();
  expect(save.mock.calls[0]![1]).toMatchObject({ scope: DEPT_SCOPE, expectedVersion: 4, fields: { sla: '98.67%', mttr: '0.21h', ceo: 'giữ' } });
  expect(screen.queryByRole('status')).not.toBeInTheDocument(); // lưu xong thì bỏ lời nhắc bấm Lưu
});

it('thiếu số: báo tên ô và team', async () => {
  loads(scopes(DEPT, { sla: '98%', mttr: '0.2h' }, { mttr: 'chậm' }, { sla: '100%' }));
  await asHead();
  await run();
  expect(screen.getByRole('status')).toHaveTextContent(
    'Chưa tính được: SLA đạt (iBHXH); MTTR (iBHXH, iXHD). Ô trống hoặc không đúng dạng 98%, 0.2h.',
  );
  expect(sla()).toHaveValue('99%');
});

it('giữ chữ đang gõ ở ô không thống kê được; ô trùng bản đã lưu thì không tính là chưa lưu', async () => {
  loads(scopes({ sla: '98%' }, { sla: '98%' }, {}, {}));
  await asHead();
  fireEvent.change(sla(), { target: { value: 'của tôi' } });
  await run();
  expect(sla()).toHaveValue('98%');
  expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Hỗ trợ cần từ CEO (nếu có)'), { target: { value: 'đang gõ' } });
  await run();
  expect(screen.getByLabelText('Hỗ trợ cần từ CEO (nếu có)')).toHaveValue('đang gõ');
  expect(screen.getByRole('button', { name: 'Lưu' })).toBeEnabled();
});

it('3 team chưa có gì: giữ nguyên ô, báo chưa có dữ liệu, Lưu vẫn tắt', async () => {
  await asHead();
  await run();
  expect(screen.getByRole('status')).toHaveTextContent('3 team chưa có dữ liệu mục I để thống kê.');
  expect(sla()).toHaveValue('cũ');
  expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled();
});

it('team có ghi nhưng không ô nào đọc được: báo ô và team, không nói là chưa có dữ liệu', async () => {
  loads(scopes(DEPT, { sla: '0.98' }, {}, {}));
  await asHead();
  await run();
  expect(screen.getByRole('status')).toHaveTextContent(
    /^Chưa tính được: SLA đạt \(TaxOnline, iBHXH, iXHD\); MTTR \(TaxOnline, iBHXH, iXHD\)\. Ô trống hoặc không đúng dạng 98%, 0\.2h\.$/,
  );
  expect(sla()).toHaveValue('cũ');
});

it('tải lại lỗi: báo ở mục I, giữ chữ đang gõ', async () => {
  await asHead();
  fireEvent.change(sla(), { target: { value: 'của tôi' } });
  load.mockRejectedValueOnce(new ApiError('INTERNAL', 500, 'Lỗi hệ thống'));
  await run();
  const alert = screen.getByRole('alert');
  expect(alert).toHaveTextContent('Lỗi hệ thống');
  expect(alert.closest('section')).toContainElement(sla());
  expect(sla()).toHaveValue('của tôi');
});

it('đổi tab thì thông báo thống kê mất', async () => {
  await asHead();
  await run();
  expect(screen.getByRole('status')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'iBHXH' }));
  fireEvent.click(screen.getByRole('tab', { name: 'Cả phòng' }));
  expect(screen.queryByText(/3 team chưa có dữ liệu/)).not.toBeInTheDocument();
});

it.each(['Tuần (WR)', 'Tháng (MR)', 'Quý (QR)'])('%s: nút chỉ có ở tab Cả phòng', async (label) => {
  await asHead();
  fireEvent.click(screen.getByRole('button', { name: label }));
  await screen.findByRole('tab', { name: 'Cả phòng' });
  expect(button()).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'iBHXH' }));
  expect(button()).not.toBeInTheDocument();
});

it('Năm (YR): không có nút', async () => {
  await asHead();
  fireEvent.click(screen.getByRole('button', { name: 'Năm (YR)' }));
  await screen.findByLabelText('Kế hoạch năm tới');
  expect(button()).not.toBeInTheDocument();
});

it('Quản lý: không có nút', async () => {
  load.mockImplementation(async (type, start) => preview(type, start, { managerTeam: 1 }));
  renderWithUser(<ReportsScreen />, MANAGER);
  await screen.findByLabelText('SLA đạt');
  expect(button()).not.toBeInTheDocument();
});
