import type { Ts24MineTicket, Ts24Status } from '@ts24-htkh/shared';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../lib/api-client';
import { Ts24OpenBadge } from './Ts24OpenBadge';

const ST = (loggedIn: boolean) => ({ reachable: true, latencyMs: null, loggedIn, odooLogin: null, odooName: null, checkedAt: null }) as Ts24Status;
const T = (status: 'created' | 'closed') => ({ status }) as unknown as Ts24MineTicket;

describe('Ts24OpenBadge', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('đã đăng nhập: hiện số ticket đang mở; làm mới khi có sự kiện', async () => {
    vi.spyOn(apiClient.ts24, 'status').mockResolvedValue(ST(true));
    const mine = vi.spyOn(apiClient.ts24, 'mine').mockResolvedValue({ items: [T('created'), T('created'), T('created'), T('closed')], synced: [] });
    const { container } = render(<Ts24OpenBadge />);
    expect(await screen.findByText('3')).toHaveClass('badge');
    expect(mine).toHaveBeenCalledWith(false);
    mine.mockResolvedValue({ items: [T('created')], synced: [] });
    act(() => window.dispatchEvent(new Event('ts24:tickets-changed')));
    expect(await screen.findByText('1')).toBeInTheDocument();
    expect(container.querySelectorAll('.badge')).toHaveLength(1);
  });

  it('chưa đăng nhập: không số, không gọi mine', async () => {
    vi.spyOn(apiClient.ts24, 'status').mockResolvedValue(ST(false));
    const mine = vi.spyOn(apiClient.ts24, 'mine');
    const { container } = render(<Ts24OpenBadge />);
    await waitFor(() => expect(apiClient.ts24.status).toHaveBeenCalled());
    expect(mine).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });
});
