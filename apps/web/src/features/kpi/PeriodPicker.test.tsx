import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PeriodPicker } from './PeriodPicker';

const value = { start: '2026-10-16', end: '2026-11-15' } as never;

describe('PeriodPicker', () => {
  it('mặc định chọn sẵn Tháng này', () => {
    render(<PeriodPicker value={value} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Tháng này' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('defaultPreset chọn sẵn chip, nhập tay thì bỏ chọn', () => {
    render(<PeriodPicker value={value} onChange={vi.fn()} defaultPreset="Tháng trước" />);
    expect(screen.getByRole('button', { name: 'Tháng trước' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Tháng này' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-10-20' } });
    expect(screen.getByRole('button', { name: 'Tháng trước' })).toHaveAttribute('aria-pressed', 'false');
  });

  describe('kỳ sai', () => {
    const start = () => screen.getByLabelText('Từ ngày');
    const end = () => screen.getByLabelText('Đến ngày');
    const type = (el: HTMLElement, v: string) => fireEvent.change(el, { target: { value: v } });
    const open = () => {
      const onChange = vi.fn();
      render(<PeriodPicker value={value} onChange={onChange} />);
      return onChange;
    };

    it.each([
      ['ngày đầu sau ngày cuối', '2026-11-20', 'Từ ngày phải trước hoặc bằng Đến ngày'],
      ['quá 400 ngày', '2025-10-01', 'Khoảng ngày tối đa 400 ngày'],
    ])('%s: lỗi gắn với ô vừa sửa, giữ ngày đã nhập, không gọi onChange', (_, v, msg) => {
      const onChange = open();
      type(start(), v);
      expect(start()).toHaveValue(v);
      expect(start()).toHaveAttribute('aria-invalid', 'true');
      expect(start()).toHaveAccessibleDescription(msg);
      expect(end()).not.toHaveAttribute('aria-invalid');
      expect(screen.getByRole('alert')).toHaveTextContent(msg);
      expect(onChange).not.toHaveBeenCalled();
    });

    it('sửa ô kia cho đúng: gọi onChange với cả hai ngày, hết lỗi', () => {
      const onChange = open();
      type(start(), '2026-11-20');
      type(end(), '2026-11-30');
      expect(onChange).toHaveBeenCalledExactlyOnceWith({ start: '2026-11-20', end: '2026-11-30' });
      expect(screen.queryByRole('alert')).toBeNull();
      expect(start()).not.toHaveAttribute('aria-invalid');
    });

    it('chọn chip: xóa lỗi và ngày sai', () => {
      const onChange = open();
      type(end(), '2026-01-01');
      fireEvent.click(screen.getByRole('button', { name: 'Tháng này' }));
      expect(screen.queryByRole('alert')).toBeNull();
      expect(end()).toHaveValue('2026-11-15');
      expect(onChange).toHaveBeenCalledTimes(1);
    });
  });
});
