import type { Ts24MineTicket, Ts24Status } from '@ts24-htkh/shared';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../lib/api-client';
import { Ts24Tabs } from './Ts24Tabs';

const pathname = vi.hoisted(() => ({ value: '/ts24/close' }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));

const ST = (loggedIn: boolean) => ({ reachable: true, latencyMs: null, loggedIn, odooLogin: null, odooName: null, checkedAt: null }) as Ts24Status;
const T = (status: 'created' | 'closed') => ({ status }) as unknown as Ts24MineTicket;

describe('Ts24Tabs', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pathname.value = '/ts24/close';
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('5 nhãn đúng thứ tự, aria-current theo trang', () => {
    vi.spyOn(apiClient.ts24, 'status').mockResolvedValue(ST(false));
    render(<Ts24Tabs />);
    const links = screen.getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/ts24/images', '/ts24/ticket', '/ts24/email', '/ts24/close', '/ts24/settings']);
    expect(links[0]).toHaveTextContent('Tạo từ ảnh');
    expect(links[3]).toHaveAttribute('aria-current', 'page');
    expect(links[0]).not.toHaveAttribute('aria-current');
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ inline: 'nearest', block: 'nearest' });
  });

  it('scrollIntoView trả Promise (Chrome mới): đổi trang và gỡ không lỗi', () => {
    vi.spyOn(apiClient.ts24, 'status').mockResolvedValue(ST(false));
    Element.prototype.scrollIntoView = vi.fn(() => Promise.resolve()) as unknown as Element['scrollIntoView'];
    const { rerender, unmount } = render(<Ts24Tabs />);
    pathname.value = '/ts24/images';
    rerender(<Ts24Tabs />);
    expect(() => unmount()).not.toThrow();
  });

  it('đã đăng nhập: hiện số ticket đang mở; làm mới khi có sự kiện', async () => {
    vi.spyOn(apiClient.ts24, 'status').mockResolvedValue(ST(true));
    const mine = vi.spyOn(apiClient.ts24, 'mine').mockResolvedValue({ items: [T('created'), T('created'), T('created'), T('closed')], synced: [] });
    render(<Ts24Tabs />);
    expect(await screen.findByText('3')).toBeInTheDocument();
    expect(mine).toHaveBeenCalledWith(false);
    mine.mockResolvedValue({ items: [T('created')], synced: [] });
    act(() => window.dispatchEvent(new Event('ts24:tickets-changed')));
    expect(await screen.findByText('1')).toBeInTheDocument();
  });

  it('chưa đăng nhập: không số, không gọi mine', async () => {
    vi.spyOn(apiClient.ts24, 'status').mockResolvedValue(ST(false));
    const mine = vi.spyOn(apiClient.ts24, 'mine');
    render(<Ts24Tabs />);
    await waitFor(() => expect(apiClient.ts24.status).toHaveBeenCalled());
    expect(mine).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Đóng ticket' })).toBeInTheDocument();
  });
});
