import type { CurrentUser, TeamKpi } from '@ts24-htkh/shared';
import { runningMonthPeriod } from '@ts24-htkh/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { TEAMS, overview, row, teamKpi, trend } from './fixtures.test-utils';
import { renderWithUser } from '../../test/render-with-user';
import { saveBlob } from '../reports/saveBlob';
import { TeamKpiScreen } from './TeamKpiScreen';
import { LOAD_FAIL, expectRetry } from '../../test/retry';
vi.mock('../reports/saveBlob', () => ({ saveBlob: vi.fn().mockResolvedValue(undefined) }));

const MANAGER: CurrentUser = { id: 'm2', email: 'quan.ly.2@example.com', fullName: 'Quản Lý Hai', role: 'manager', teamId: 't2', avatarKey: null };
const HEAD: CurrentUser = { id: 'h', email: 'truong.phong@example.com', fullName: 'Trưởng Phòng', role: 'head', teamId: null, avatarKey: null };

let team: ReturnType<typeof vi.spyOn>;
let ov: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.restoreAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-19T05:00:00Z'));
  vi.spyOn(apiClient.teams, 'list').mockResolvedValue(TEAMS);
  team = vi.spyOn(apiClient.kpi, 'team').mockImplementation(async (id: string) => teamKpi([row({})], TEAMS.find((t) => t.id === id)));
  ov = vi.spyOn(apiClient.kpi, 'overview').mockResolvedValue(overview());
  vi.spyOn(apiClient.kpi, 'followUp').mockResolvedValue({ workdays: 3, todayMissing: null, last8Days: [], people: [] });
  vi.spyOn(apiClient.kpi, 'trend').mockImplementation(async (_t: string, unit: 'week' | 'month') => trend(unit, [1, 2]));
});
afterEach(() => vi.useRealTimers());

describe('TeamKpiScreen', () => {
  it('Quản lý: không có hàng tab, gọi kpi.team(team mình, kỳ tháng đang chạy)', async () => {
    const p = runningMonthPeriod('2026-11-19' as never);
    renderWithUser(<TeamKpiScreen />, MANAGER);
    await waitFor(() => expect(team).toHaveBeenCalledWith('t2', { from: p.start, to: p.end }));
    expect(await screen.findByRole('table', { name: 'Thành viên' })).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(document.querySelector('div.team-card')).toHaveTextContent('iBHXHBảo hiểm xã hội và Quản lý nhân sự');
    expect(team).toHaveBeenCalledTimes(1);
    expect(ov).not.toHaveBeenCalled();
  });

  it('Trưởng phòng: 3 tab theo shortName (title = tên đầy đủ) + "Tổng quan phòng"', async () => {
    renderWithUser(<TeamKpiScreen />, HEAD);
    const tabs = await screen.findAllByRole('tab');
    expect(tabs).toHaveLength(4);
    ['TaxOnline', 'iBHXH', 'iXHD', 'Tổng quan phòng'].forEach((name, i) => expect(tabs[i]).toHaveAccessibleName(name));
    expect(tabs[0]).toHaveAttribute('title', TEAMS[0]!.name);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(team).toHaveBeenLastCalledWith('t1', expect.anything()));

    fireEvent.click(screen.getByRole('tab', { name: 'iBHXH' }));
    await waitFor(() => expect(team).toHaveBeenLastCalledWith('t2', expect.anything()));

    fireEvent.click(screen.getByRole('tab', { name: 'Tổng quan phòng' }));
    expect(await screen.findByRole('table', { name: 'Theo team' })).toBeInTheDocument();
    expect(ov).toHaveBeenCalled();
  });

  it('Trưởng phòng: phím ←/→/Home/End chuyển tab, tab chọn giữ tabIndex 0, panel gắn aria-controls', async () => {
    renderWithUser(<TeamKpiScreen />, HEAD);
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1, -1]);
    const panel = screen.getByRole('tabpanel');
    expect(tabs[0]).toHaveAttribute('aria-controls', panel.id);
    expect(panel).toHaveAttribute('aria-labelledby', tabs[0]!.id);

    fireEvent.keyDown(tabs[0]!, { key: 'ArrowRight' });
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[1]).toHaveFocus();
    expect(tabs.map((t) => t.tabIndex)).toEqual([-1, 0, -1, -1]);
    expect(tabs[0]).not.toHaveAttribute('aria-controls');
    fireEvent.keyDown(tabs[1]!, { key: 'End' });
    expect(tabs[3]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tabs[3]!, { key: 'ArrowRight' });
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowLeft' });
    expect(tabs[3]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tabs[3]!, { key: 'Home' });
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[0]).toHaveFocus();
    await waitFor(() => expect(team).toHaveBeenLastCalledWith('t1', expect.anything()));
    await screen.findByRole('table', { name: 'Thành viên' });
  });

  it('Trưởng phòng: danh sách team chưa về thì hiện khung chờ, lỗi thì chỉ hiện thông báo', async () => {
    vi.mocked(apiClient.teams.list).mockRejectedValue(new ApiError('INTERNAL', 500, 'Lỗi hệ thống'));
    renderWithUser(<TeamKpiScreen />, HEAD);
    expect(screen.getByRole('status', { name: 'Đang tải' })).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Lỗi hệ thống');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('đổi kỳ nhanh gọi lại kpi.team', async () => {
    renderWithUser(<TeamKpiScreen />, MANAGER);
    await screen.findByRole('table', { name: 'Thành viên' });
    fireEvent.click(screen.getByRole('button', { name: 'Tháng trước' }));
    await waitFor(() => expect(team).toHaveBeenLastCalledWith('t2', { from: '2026-10-16', to: '2026-11-15' }));
  });

  describe('khung giữ chỗ thẻ team', () => {
    const cards = () => document.querySelectorAll('div.team-card');
    const pending = () => {
      let resolve!: (d: TeamKpi) => void;
      let reject!: (e: unknown) => void;
      team.mockReturnValueOnce(
        new Promise<TeamKpi>((res, rej) => {
          resolve = res;
          reject = rej;
        }),
      );
      return { resolve: (d: TeamKpi) => act(async () => resolve(d)), reject: (e: unknown) => act(async () => reject(e)) };
    };

    it('Quản lý: có khung khi đang tải, có dữ liệu thì thay bằng thẻ', async () => {
      const call = pending();
      renderWithUser(<TeamKpiScreen />, MANAGER);
      expect(document.querySelectorAll('div.team-card[aria-hidden="true"]')).toHaveLength(1);
      await call.resolve(teamKpi([row({})], TEAMS[1]));
      expect(cards()).toHaveLength(1);
      expect(cards()[0]).not.toHaveAttribute('aria-hidden');
      expect(cards()[0]).toHaveTextContent('iBHXH');
    });

    it('Quản lý: tải lỗi thì bỏ khung', async () => {
      const call = pending();
      renderWithUser(<TeamKpiScreen />, MANAGER);
      expect(cards()).toHaveLength(1);
      await call.reject(new ApiError('INTERNAL', 500, 'Lỗi hệ thống'));
      expect(cards()).toHaveLength(0);
      expect(screen.getByRole('alert')).toHaveTextContent('Lỗi hệ thống');
    });

    it('Quản lý đã có thẻ: đổi kỳ tải lỗi thì giữ thẻ', async () => {
      renderWithUser(<TeamKpiScreen />, MANAGER);
      await screen.findByRole('table', { name: 'Thành viên' });
      team.mockRejectedValueOnce(new ApiError('INTERNAL', 500, 'Lỗi hệ thống'));
      fireEvent.click(screen.getByRole('button', { name: 'Tháng trước' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Lỗi hệ thống');
      expect(cards()).toHaveLength(1);
      expect(cards()[0]).toHaveTextContent('iBHXH');
    });

    it('Trưởng phòng: không có khung', async () => {
      pending();
      renderWithUser(<TeamKpiScreen />, HEAD);
      expect(cards()).toHaveLength(0);
      await screen.findAllByRole('tab');
      expect(cards()).toHaveLength(0);
    });
  });

  it.each([
    ['Nhân viên', { ...MANAGER, role: 'staff' as const }],
    ['Quản lý chưa có team', { ...MANAGER, teamId: null }],
  ])('%s: chỉ thấy câu quyền, không có bộ chọn kỳ, nút xuất hay Thử lại, không gọi API', (_, user) => {
    renderWithUser(<TeamKpiScreen />, user);
    expect(screen.getByRole('alert')).toHaveTextContent('Bạn không có quyền xem báo cáo team');
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByLabelText('Từ ngày')).toBeNull();
    expect(document.querySelector('.team-card')).toBeNull();
    expect(team).not.toHaveBeenCalled();
    expect(apiClient.kpi.followUp).not.toHaveBeenCalled();
  });

  describe('thẻ theo dõi và bảng cùng tải lỗi', () => {
    const FAIL = new ApiError('INTERNAL', 500, 'Lỗi hệ thống');

    it('một khối lỗi; Thử lại tải lại cả hai', async () => {
      team.mockRejectedValueOnce(FAIL);
      vi.mocked(apiClient.kpi.followUp).mockRejectedValueOnce(FAIL);
      renderWithUser(<TeamKpiScreen />, MANAGER);
      await waitFor(() => expect(screen.getAllByText('Lỗi hệ thống')).toHaveLength(1));
      expect(screen.queryByRole('heading', { name: 'Theo dõi báo cáo' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
      expect(await screen.findByRole('table', { name: 'Thành viên' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Theo dõi báo cáo' })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(team).toHaveBeenCalledTimes(2);
      expect(apiClient.kpi.followUp).toHaveBeenCalledTimes(2);
    });

    it('hai lỗi khác nhau: một khối, đủ cả hai câu', async () => {
      team.mockRejectedValueOnce(FAIL);
      vi.mocked(apiClient.kpi.followUp).mockRejectedValueOnce(new ApiError('NETWORK', 0, 'Mất kết nối'));
      renderWithUser(<TeamKpiScreen />, MANAGER);
      expect(await screen.findByText('Bảng team: Lỗi hệ thống. Theo dõi báo cáo: Mất kết nối.')).toBeInTheDocument();
      expect(screen.getAllByRole('alert')).toHaveLength(1);
    });

    it('đổi kỳ sau khi cùng lỗi: hiện lại cả hai phần', async () => {
      team.mockRejectedValueOnce(FAIL);
      vi.mocked(apiClient.kpi.followUp).mockRejectedValueOnce(FAIL);
      renderWithUser(<TeamKpiScreen />, MANAGER);
      await screen.findByRole('button', { name: 'Thử lại' });
      fireEvent.click(screen.getByRole('button', { name: 'Tháng trước' }));
      expect(await screen.findByRole('table', { name: 'Thành viên' })).toBeInTheDocument();
      expect(screen.queryByText('Lỗi hệ thống')).toBeNull();
    });

    it.each(['theo dõi', 'bảng'])('chỉ %s lỗi: phần kia vẫn hiện', async (which) => {
      if (which === 'bảng') team.mockRejectedValue(FAIL);
      else vi.mocked(apiClient.kpi.followUp).mockRejectedValue(FAIL);
      renderWithUser(<TeamKpiScreen />, MANAGER);
      expect(await screen.findByText('Lỗi hệ thống')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Theo dõi báo cáo' })).toBeInTheDocument();
      if (which === 'theo dõi') expect(await screen.findByRole('table', { name: 'Thành viên' })).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Thử lại' })).toHaveLength(1);
    });
  });

  it('Quản lý: thẻ Theo dõi báo cáo đứng trước bảng team, theo kỳ đang chọn', async () => {
    const p = runningMonthPeriod('2026-11-19' as never);
    renderWithUser(<TeamKpiScreen />, MANAGER);
    const card = await screen.findByRole('heading', { name: 'Theo dõi báo cáo' });
    const table = await screen.findByRole('table', { name: 'Thành viên' });
    expect(card.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(apiClient.kpi.followUp).toHaveBeenCalledWith('t2', { from: p.start, to: p.end });
  });

  it.each(['tải xong', 'tải lỗi'])('bảng thành viên chờ thẻ Theo dõi báo cáo %s rồi mới hiện nên không nhảy', async (how) => {
    let done!: () => void;
    vi.mocked(apiClient.kpi.followUp).mockReturnValue(
      new Promise((res, rej) => {
        done = () => (how === 'tải lỗi' ? rej(new ApiError('X', 500, 'Lỗi')) : res({ workdays: 3, todayMissing: [], last8Days: [], people: [] }));
      }),
    );
    renderWithUser(<TeamKpiScreen />, MANAGER);
    await waitFor(() => expect(document.querySelector('div.team-card')).toHaveTextContent('iBHXH'));
    expect(screen.queryByRole('table', { name: 'Thành viên' })).toBeNull();
    await act(async () => done());
    expect(await screen.findByRole('table', { name: 'Thành viên' })).toBeInTheDocument();
  });

  it('Xuất Excel: có khi đã chọn team, gọi teamFile(teamId, kỳ); không có ở "Tổng quan phòng"', async () => {
    const p = runningMonthPeriod('2026-11-19' as never);
    const blob = new Blob(['x']);
    const file = vi.spyOn(apiClient.kpi, 'teamFile').mockResolvedValue({ blob, fileName: 'KPI-team.xlsx' });
    renderWithUser(<TeamKpiScreen />, HEAD);
    await screen.findAllByRole('tab');
    fireEvent.click(await screen.findByRole('button', { name: 'Xuất Excel' }));
    await waitFor(() => expect(file).toHaveBeenCalledWith('t1', { from: p.start, to: p.end }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(blob, 'KPI-team.xlsx'));
    fireEvent.click(screen.getByRole('tab', { name: 'Tổng quan phòng' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Xuất Excel' })).not.toBeInTheDocument());
  });

  it('Xuất Excel lỗi hiện banner-error', async () => {
    vi.spyOn(apiClient.kpi, 'teamFile').mockRejectedValue(new ApiError('FORBIDDEN', 403, 'Không có quyền'));
    renderWithUser(<TeamKpiScreen />, MANAGER);
    fireEvent.click(await screen.findByRole('button', { name: 'Xuất Excel' }));
    expect(await screen.findByText('Không có quyền')).toHaveClass('banner-error');
  });
});

it('Trưởng phòng: tải danh sách team lỗi, Thử lại hiện tab', async () => {
  vi.mocked(apiClient.teams.list).mockRejectedValueOnce(LOAD_FAIL);
  renderWithUser(<TeamKpiScreen />, HEAD);
  await expectRetry(() => screen.findByRole('tab', { name: 'iBHXH' }));
});
