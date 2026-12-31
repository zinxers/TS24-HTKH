import type { CurrentUser, ReportNoteScope } from '@ts24-htkh/shared';
import { DEPT_SCOPE, reportPeriods } from '@ts24-htkh/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi, type MockInstance } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import { TEAMS, TODAY, preview, scopeNote } from './fixtures.test-utils';
import { ReportsScreen } from './ReportsScreen';

const router = vi.hoisted(() => ({ push: vi.fn() })); // cố định như router thật
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const HEAD: CurrentUser = { id: 'h', email: 'truong.phong@example.com', fullName: 'Trưởng Phòng', role: 'head', teamId: null, avatarKey: null };
const CONFLICT = 'Nội dung vừa được người khác sửa, vui lòng tải lại';
const NOTICE = 'Đang dùng chữ của Tuần 46 tháng 11/2026. Kiểm tra rồi bấm Lưu.';
const PREVIOUS = { label: 'Tuần 46 tháng 11/2026', fields: { sla: '98%', mttr: '0.2h', ceo: 'giữ' } };
const RUNNING = reportPeriods('WR', TODAY as never)[0]!.start;

const dept = scopeNote(DEPT_SCOPE, { previous: PREVIOUS });
const scopes = (d: ReportNoteScope, teams: Partial<ReportNoteScope>[] = [{}, {}, {}]) => [d, ...teams.map((t, i) => scopeNote(TEAMS[i]!.id, t))];
let load: MockInstance<typeof apiClient.reports.preview>;
const loads = (s: ReportNoteScope[]) => load.mockImplementation(async (type, start) => preview(type, start, { scopes: s }));

const sla = () => screen.getByLabelText('SLA đạt');
const mttr = () => screen.getByLabelText('MTTR', { selector: 'input' });
const ceo = () => screen.getByLabelText('Hỗ trợ cần từ CEO (nếu có)');
const saveButton = () => screen.getByRole('button', { name: 'Lưu' });
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
/** Bấm nút rồi xác nhận trong hộp thoại cùng tên nút. */
const confirm = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
  fireEvent.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name }));
  await closed();
};
const openRunning = async () => {
  renderWithUser(<ReportsScreen />, HEAD);
  await screen.findByRole('table', { name: 'Số liệu theo team' });
  fireEvent.change(screen.getByLabelText('Kỳ'), { target: { value: RUNNING } });
  await waitFor(() => expect(load).toHaveBeenLastCalledWith('WR', RUNNING));
  await screen.findByLabelText('SLA đạt');
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-23T03:00:00Z'));
  load = vi.spyOn(apiClient.reports, 'preview');
  loads(scopes(dept));
});
afterEach(() => vi.useRealTimers());

it('điền sẵn chữ kỳ trước, báo kỳ nguồn, nút Lưu bật', async () => {
  await openRunning();
  expect(sla()).toHaveValue('98%');
  expect(screen.getByText(NOTICE)).toBeInTheDocument();
  expect(saveButton()).toBeEnabled();
});

it('lưu được mà không cần sửa; lưu xong câu báo mất, nút Lưu tắt', async () => {
  const save = vi
    .spyOn(apiClient.reports, 'saveNotes')
    .mockResolvedValue({ scopes: scopes(scopeNote(DEPT_SCOPE, { version: 1, fields: PREVIOUS.fields })) });
  await openRunning();
  await confirm('Lưu');
  expect(save).toHaveBeenCalledWith('WR', { start: RUNNING, scope: DEPT_SCOPE, fields: PREVIOUS.fields, expectedVersion: null });
  expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  expect(sla()).toHaveValue('98%');
  expect(saveButton()).toBeDisabled();
});

it('xóa ô đã nạp: ô vẫn trống, lưu gửi ô trống', async () => {
  const save = vi
    .spyOn(apiClient.reports, 'saveNotes')
    .mockResolvedValue({ scopes: scopes(scopeNote(DEPT_SCOPE, { version: 1, fields: { mttr: '0.2h', ceo: 'giữ' } })) });
  await openRunning();
  fireEvent.change(sla(), { target: { value: '' } });
  expect(sla()).toHaveValue('');
  await confirm('Lưu');
  expect(save.mock.calls[0]![1].fields).toEqual({ ...PREVIOUS.fields, sla: '' });
  expect(sla()).toHaveValue('');
});

it('chưa sửa thì chuyển tab, rời trang không hỏi', async () => {
  await openRunning();
  const leave = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(leave);
  expect(leave.defaultPrevented).toBe(false);
  fireEvent.click(screen.getByRole('tab', { name: 'iBHXH' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(sla()).toHaveValue('');
});

it('đã sửa thì chuyển tab phải hỏi', async () => {
  await openRunning();
  fireEvent.change(sla(), { target: { value: '99%' } });
  fireEvent.click(screen.getByRole('tab', { name: 'iBHXH' }));
  expect(screen.getByRole('dialog', { name: 'Bỏ nội dung chưa lưu?' })).toBeInTheDocument();
});

it('tải file khi chưa lưu chữ nạp sẵn: hỏi trước', async () => {
  const file = vi.spyOn(apiClient.reports, 'file');
  await openRunning();
  fireEvent.click(screen.getByRole('button', { name: 'Tải file xlsx' }));
  expect(screen.getByRole('dialog', { name: 'Tải file khi chưa lưu?' })).toHaveTextContent(
    'File dùng nội dung chữ đã lưu; chữ trên màn hình chưa lưu sẽ không có trong file.',
  );
  expect(file).not.toHaveBeenCalled();
});

it('409 khi lưu bản nạp sẵn: hiện bản người khác vừa lưu, bỏ câu báo', async () => {
  vi.spyOn(apiClient.reports, 'saveNotes').mockRejectedValue(new ApiError('CONFLICT', 409, CONFLICT));
  await openRunning();
  loads(scopes(scopeNote(DEPT_SCOPE, { version: 1, fields: { sla: 'người khác' } })));
  await confirm('Lưu');
  expect(await screen.findByText(CONFLICT)).toBeInTheDocument();
  await waitFor(() => expect(sla()).toHaveValue('người khác'));
  expect(mttr()).toHaveValue('');
  expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
});

it('Thống kê trên bản nạp sẵn: ô mục I theo chữ team đã lưu, ô khác giữ chữ nạp', async () => {
  loads(
    scopes(dept, [
      { fields: { sla: '98%' }, version: 1 },
      { fields: { sla: '99%' }, version: 1 },
      { fields: { sla: '99%' }, version: 1 },
    ].map((t, i) => (i === 0 ? { ...t, previous: { label: PREVIOUS.label, fields: { mttr: '9h' } } } : t))),
  );
  await openRunning();
  await confirm('Thống kê');
  expect(sla()).toHaveValue('98.67%');
  expect(mttr()).toHaveValue('0.2h');
  expect(ceo()).toHaveValue('giữ');
});

it('Thống kê ra số bằng số nạp sẵn: thay được ô đã sửa', async () => {
  loads(scopes(dept, [1, 2, 3].map(() => ({ fields: { sla: '98%' }, version: 1 }))));
  await openRunning();
  fireEvent.change(sla(), { target: { value: '50%' } });
  await confirm('Thống kê');
  expect(sla()).toHaveValue('98%');
});

it.each([' ', '\n'])('gõ thêm vào cuối ô đã nạp: giữ dấu cách, xuống dòng (%j)', async (gap) => {
  await openRunning();
  fireEvent.change(ceo(), { target: { value: `giữ${gap}` } });
  expect(ceo()).toHaveValue(`giữ${gap}`);
  fireEvent.click(screen.getByRole('tab', { name: 'iBHXH' })); // chỉ khác khoảng trắng: chưa tính là sửa
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('Thống kê: ô chỉ khác khoảng trắng không đè bản người khác vừa lưu', async () => {
  await openRunning();
  fireEvent.change(ceo(), { target: { value: 'giữ ' } });
  loads(scopes(scopeNote(DEPT_SCOPE, { version: 1, fields: { ceo: 'người khác' } })));
  await confirm('Thống kê');
  expect(ceo()).toHaveValue('người khác');
});

it('409: ô chỉ khác khoảng trắng không đè bản người khác vừa lưu, ô đã sửa thì giữ', async () => {
  vi.spyOn(apiClient.reports, 'saveNotes').mockRejectedValue(new ApiError('CONFLICT', 409, CONFLICT));
  await openRunning();
  fireEvent.change(ceo(), { target: { value: 'giữ ' } });
  fireEvent.change(sla(), { target: { value: 'của tôi' } });
  loads(scopes(scopeNote(DEPT_SCOPE, { version: 1, fields: { sla: 'người khác', ceo: 'người khác' } })));
  await confirm('Lưu');
  await waitFor(() => expect(ceo()).toHaveValue('người khác'));
  expect(sla()).toHaveValue('của tôi');
});
