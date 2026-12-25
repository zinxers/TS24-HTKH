import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../lib/api-client';
import { TEAMS, phanLoai, row, teamKpi, trend } from './fixtures.test-utils';
import { TeamTable } from './TeamTable';
import { LOAD_FAIL, expectRetry } from '../../test/retry';

const RANGE = { start: '2026-10-16', end: '2026-11-15' } as never;
let team: ReturnType<typeof vi.spyOn>;
let member: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.restoreAllMocks();
  team = vi.spyOn(apiClient.kpi, 'team');
  member = vi.spyOn(apiClient.kpi, 'member').mockResolvedValue({
    team: TEAMS[0]!,
    userId: 'u1',
    fullName: 'Lê Thị An',
    avatarKey: null,
    money: 12000,
    items: [{ createdAt: '2026-11-15T09:42:00.000Z', ticket: 'TICKET/88412', kenh: 'Chat Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng', noiDung: 'Hướng dẫn kê khai', amount: 1000 }],
  });
  vi.spyOn(apiClient.kpi, 'trend').mockResolvedValue(trend('week', [1, 2]));
});

describe('TeamTable', () => {
  it('ảnh đại diện trước tên; tên truy cập của nút không đổi', async () => {
    team.mockResolvedValue(teamKpi([row({ avatarKey: 'k1' }), row({ userId: 'u3', fullName: 'Hoàng Lan', active: false })]));
    render(<TeamTable teamId="t1" range={RANGE} />);
    const cell = (await screen.findByRole('button', { name: 'Lê Thị An' })).closest('th')!;
    expect(cell.querySelector('.avatar img')).toHaveAttribute('src', '/api/v1/users/u1/avatar?v=k1');
    expect(screen.getByRole('button', { name: 'Hoàng Lan' }).closest('th')!.querySelector('.avatar')).toHaveTextContent('HL');
  });

  it('nhãn "Quản lý", "Không hoạt động", hàng Tổng, thẻ người có báo cáo', async () => {
    team.mockResolvedValue(
      teamKpi([
        row({}),
        row({ userId: 'u2', fullName: 'Trần Quốc Cường', role: 'manager' }),
        row({ userId: 'u3', fullName: 'Hoàng Lan', active: false }),
        row({ userId: 'u4', fullName: 'Ngô Gia Khánh', total: 0, money: 0, days: 0 }),
      ]),
    );
    render(<TeamTable teamId="t1" range={RANGE} />);
    const table = await screen.findByRole('table', { name: 'Thành viên' });
    expect(team).toHaveBeenCalledWith('t1', { from: '2026-10-16', to: '2026-11-15' });
    expect(within(table).getByRole('row', { name: /Trần Quốc Cường/ })).toHaveTextContent('Quản lý');
    const off = within(table).getByRole('row', { name: /Hoàng Lan/ });
    expect(off).toHaveTextContent('Không hoạt động');
    expect(off).toHaveClass('off');
    expect(within(table).getByRole('row', { name: /Lê Thị An/ })).not.toHaveTextContent('Quản lý');
    const foot = within(table).getByRole('row', { name: /^Tổng/ });
    expect(foot).toHaveTextContent('33');
    expect(foot).toHaveTextContent('36.000');
    expect(screen.getByText('3 / 4')).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'PI / PO' })).toBeInTheDocument();
  });

  it('chưa có dữ liệu: khung chờ', () => {
    team.mockReturnValue(new Promise(() => undefined));
    render(<TeamTable teamId="t1" range={RANGE} />);
    expect(screen.getByRole('status', { name: 'Đang tải' })).toHaveAttribute('aria-busy', 'true');
  });

  it('gọi onTeam với team của dữ liệu', async () => {
    team.mockResolvedValue(teamKpi([row({})], TEAMS[1]));
    const onTeam = vi.fn();
    render(<TeamTable teamId="t2" range={RANGE} onTeam={onTeam} />);
    await screen.findByRole('table', { name: 'Thành viên' });
    expect(onTeam).toHaveBeenCalledExactlyOnceWith(TEAMS[1], null);
  });

  it('tải lỗi: gọi onTeam với null và câu lỗi', async () => {
    team.mockRejectedValue(new Error('x'));
    const onTeam = vi.fn();
    render(<TeamTable teamId="t2" range={RANGE} onTeam={onTeam} />);
    await screen.findByRole('alert');
    expect(onTeam).toHaveBeenCalledExactlyOnceWith(null, expect.any(String));
  });

  it('team rỗng hiện "Chưa có dữ liệu"', async () => {
    team.mockResolvedValue(teamKpi([]));
    render(<TeamTable teamId="t1" range={RANGE} />);
    expect(await screen.findByText('Chưa có dữ liệu')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Thành viên' })).not.toBeInTheDocument();
  });

  it('bấm tên gọi kpi.member và mở chi tiết; Đóng thì ẩn', async () => {
    team.mockResolvedValue(teamKpi([row({})]));
    render(<TeamTable teamId="t1" range={RANGE} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Lê Thị An' }));
    await waitFor(() => expect(member).toHaveBeenCalledWith('t1', 'u1', { from: '2026-10-16', to: '2026-11-15' }));
    const panel = await screen.findByRole('region', { name: 'Chi tiết thành viên' });
    expect(within(panel).getByText('TICKET/88412')).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('region', { name: 'Chi tiết thành viên' })).not.toBeInTheDocument();
  });
});

describe('TeamTable: Thử lại', () => {
  it('tải lỗi: Thử lại hiện bảng', async () => {
    team.mockRejectedValueOnce(LOAD_FAIL).mockResolvedValue(teamKpi([row({})]));
    render(<TeamTable teamId="t1" range={RANGE} />);
    await expectRetry(() => screen.findByRole('table', { name: 'Thành viên' }));
  });

  it('bấm Thử lại rồi đổi kỳ: lần gọi cũ trả về sau không ghi đè', async () => {
    let finishOld!: (d: unknown) => void;
    team
      .mockRejectedValueOnce(LOAD_FAIL)
      .mockReturnValueOnce(new Promise((r) => (finishOld = r)))
      .mockResolvedValue(teamKpi([row({ fullName: 'Kỳ Mới' })]));
    const { rerender } = render(<TeamTable teamId="t1" range={RANGE} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    rerender(<TeamTable teamId="t1" range={{ start: '2026-11-16', end: '2026-12-15' } as never} />);
    expect(await screen.findByRole('button', { name: 'Kỳ Mới' })).toBeInTheDocument();
    await act(async () => finishOld(teamKpi([row({ fullName: 'Kỳ Cũ' })])));
    expect(screen.getByRole('button', { name: 'Kỳ Mới' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kỳ Cũ' })).toBeNull();
  });
});

it('Đóng chi tiết: focus về tên đã bấm', async () => {
  team.mockResolvedValue(teamKpi([row({}), row({ userId: 'u2', fullName: 'Trần Quốc Cường' })]));
  render(<TeamTable teamId="t1" range={RANGE} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Trần Quốc Cường' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Đóng' }));
  expect(screen.getByRole('button', { name: 'Trần Quốc Cường' })).toHaveFocus();
});

it('kỳ không có báo cáo: một câu, không có hàng thẻ số và bảng toàn số 0', async () => {
  team.mockResolvedValue(teamKpi([row({ total: 0, money: 0, days: 0 })]));
  render(<TeamTable teamId="t1" range={RANGE} />);
  expect(await screen.findByText('Kỳ này team chưa có báo cáo nào. Chọn kỳ khác để xem số liệu.')).toBeInTheDocument();
  expect(screen.queryByText('Người có báo cáo')).toBeNull();
  expect(screen.queryByRole('table', { name: 'Thành viên' })).toBeNull();
  expect(screen.queryByRole('heading', { name: 'Thành viên' })).toBeNull();
});

it('team chưa có ticket nhưng có người đã gửi khi ở team khác: vẫn có bảng', async () => {
  team.mockResolvedValue(teamKpi([row({ total: 0, money: 0, days: 2 })]));
  render(<TeamTable teamId="t1" range={RANGE} />);
  expect(await screen.findByRole('table', { name: 'Thành viên' })).toBeInTheDocument();
});

it('câu dưới bảng nói cách sắp xếp', async () => {
  team.mockResolvedValue(teamKpi([row({})]));
  render(<TeamTable teamId="t1" range={RANGE} />);
  expect(await screen.findByText(/Bấm tiêu đề cột để sắp xếp\./)).toBeInTheDocument();
});

describe('TeamTable: cột và sắp xếp', () => {
  const ROWS = [
    row({ userId: 'a', fullName: 'Đỗ Văn Ba', total: 5, money: 9000, days: 2 }),
    row({ userId: 'b', fullName: 'Ân Thị Bốn', total: 12, money: 5000, days: 2 }),
    row({ userId: 'c', fullName: 'Vũ Năm', total: 5, money: 7000, days: 1 }),
  ];
  const heads = () => within(screen.getByRole('table', { name: 'Thành viên' })).getAllByRole('columnheader');
  const head = (name: string) =>
    within(screen.getByRole('table', { name: 'Thành viên' })).getByRole('columnheader', { name });
  const sortBy = (name: string) => fireEvent.click(within(head(name)).getByRole('button', { name }));
  const names = () =>
    [...screen.getByRole('table', { name: 'Thành viên' }).querySelectorAll('tbody th button')].map((b) => b.textContent);
  const API = ['Đỗ Văn Ba', 'Ân Thị Bốn', 'Vũ Năm'];

  beforeEach(async () => {
    team.mockResolvedValue(teamKpi(ROWS));
  });
  const open = async () => {
    const r = render(<TeamTable teamId="t1" range={RANGE} />);
    await screen.findByRole('table', { name: 'Thành viên' });
    return r;
  };

  it('Tổng và Tiền đứng ngay sau Họ tên ở đầu bảng, thân và dòng Tổng; mọi th có scope', async () => {
    await open();
    expect(heads().map((h) => h.textContent)).toEqual([
      'Họ tên', 'Tổng', 'Tiền', 'PI / PO', 'Teamviewer', 'Email', 'Chat', 'Trường hợp khó', 'Chăm sóc KH', 'Ngày có BC',
    ]);
    const table = screen.getByRole('table', { name: 'Thành viên' });
    for (const th of table.querySelectorAll('th')) expect(th).toHaveAttribute('scope');
    const cells = (tr: Element) => [...tr.querySelectorAll('td')].map((td) => td.textContent);
    expect(cells(table.querySelector('tbody tr')!).slice(0, 2)).toEqual(['5', '9.000']);
    expect(cells(table.querySelector('tbody tr')!).at(-1)).toBe('2');
    expect(cells(table.querySelector('tfoot tr')!).slice(0, 2)).toEqual(['22', '21.000']);
  });

  it('chưa bấm: giữ thứ tự API, không th nào có aria-sort', async () => {
    await open();
    expect(names()).toEqual(API);
    for (const h of heads()) expect(h).not.toHaveAttribute('aria-sort');
  });

  it('Tổng: giảm dần rồi tăng dần; bằng nhau giữ thứ tự API; dòng Tổng luôn ở tfoot', async () => {
    await open();
    sortBy('Tổng');
    expect(names()).toEqual(['Ân Thị Bốn', 'Đỗ Văn Ba', 'Vũ Năm']);
    expect(head('Tổng')).toHaveAttribute('aria-sort', 'descending');
    sortBy('Tổng');
    expect(names()).toEqual(['Đỗ Văn Ba', 'Vũ Năm', 'Ân Thị Bốn']);
    expect(head('Tổng')).toHaveAttribute('aria-sort', 'ascending');
    expect(heads().filter((h) => h.hasAttribute('aria-sort'))).toHaveLength(1);
    expect(screen.getByRole('table', { name: 'Thành viên' }).querySelector('tfoot th')).toHaveTextContent('Tổng');
  });

  it('Họ tên: lần đầu tăng dần theo bảng chữ cái tiếng Việt', async () => {
    await open();
    sortBy('Tiền');
    expect(names()).toEqual(['Đỗ Văn Ba', 'Vũ Năm', 'Ân Thị Bốn']);
    sortBy('Họ tên');
    expect(names()).toEqual(['Ân Thị Bốn', 'Đỗ Văn Ba', 'Vũ Năm']);
    expect(head('Họ tên')).toHaveAttribute('aria-sort', 'ascending');
  });

  it('sắp xếp không đóng chi tiết đang mở', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Vũ Năm' }));
    await screen.findByRole('region', { name: 'Chi tiết thành viên' });
    sortBy('Tổng');
    expect(screen.getByRole('region', { name: 'Chi tiết thành viên' })).toBeInTheDocument();
    expect(member).toHaveBeenCalledTimes(1);
  });

  it('đổi kỳ khi mạng chậm: che số kỳ cũ, giữ bố cục và biểu đồ', async () => {
    const { rerender } = await open();
    team.mockReturnValue(new Promise(() => undefined));
    rerender(<TeamTable teamId="t1" range={{ start: '2026-11-16', end: '2026-12-15' } as never} />);
    const table = screen.getByRole('table', { name: 'Thành viên', hidden: true });
    expect(table.closest('.stale')).toHaveAttribute('aria-hidden', 'true');
    expect(table.closest('.stale')).toHaveAttribute('inert');
    expect(screen.getByText('Ticket', { selector: '.l' }).closest('.stale')).not.toBeNull();
    expect(screen.getByRole('heading', { name: /Xu hướng/ })).toBeInTheDocument();
  });

  it('đổi kỳ giữ cách sắp xếp', async () => {
    const { rerender } = await open();
    sortBy('Tổng');
    team.mockResolvedValue(teamKpi([row({ userId: 'x', fullName: 'Ít', total: 1 }), row({ userId: 'y', fullName: 'Nhiều', total: 8 })]));
    rerender(<TeamTable teamId="t1" range={{ start: '2026-11-16', end: '2026-12-15' } as never} />);
    await screen.findByRole('button', { name: 'Nhiều' });
    expect(names()).toEqual(['Nhiều', 'Ít']);
    expect(head('Tổng')).toHaveAttribute('aria-sort', 'descending');
  });
});

describe('TeamTable: ticket theo phân loại', () => {
  const NAME = { name: 'Ticket theo phân loại' };

  it('bảng nằm sau bảng Thành viên, không có cột Team', async () => {
    team.mockResolvedValue(teamKpi([row({ total: 3, byPhanLoai: phanLoai(1) })]));
    render(<TeamTable teamId="t1" range={RANGE} />);
    const table = await screen.findByRole('table', NAME);
    expect(within(table).queryByRole('columnheader', { name: 'Team' })).toBeNull();
    expect(within(table).getByRole('row', { name: /Lê Thị An/ })).toHaveTextContent(/3111$/);
    const members = screen.getByRole('table', { name: 'Thành viên' });
    expect(members.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('team chưa có ticket trong kỳ: không có bảng', async () => {
    team.mockResolvedValue(teamKpi([row({ total: 0, money: 0, days: 2 })]));
    render(<TeamTable teamId="t1" range={RANGE} />);
    await screen.findByRole('table', { name: 'Thành viên' });
    expect(screen.queryByRole('table', NAME)).toBeNull();
  });

  it('đổi kỳ khi mạng chậm: bảng cũng bị che', async () => {
    team.mockResolvedValue(teamKpi([row({ total: 3, byPhanLoai: phanLoai(1) })]));
    const { rerender } = render(<TeamTable teamId="t1" range={RANGE} />);
    await screen.findByRole('table', NAME);
    team.mockReturnValue(new Promise(() => undefined));
    rerender(<TeamTable teamId="t1" range={{ start: '2026-11-16', end: '2026-12-15' } as never} />);
    expect(screen.getByRole('table', { ...NAME, hidden: true }).closest('.stale')).toHaveAttribute('inert');
  });
});
