import { fireEvent, render, screen } from '@testing-library/react';
import type { Ts24Partner } from '@ts24-htkh/shared';
import { describe, expect, it, vi } from 'vitest';
import { PartnerCell } from './PartnerCell';

const A: Ts24Partner = { id: 1, name: 'Cty A', vat: '0301', email: 'a@x.vn' };
const B: Ts24Partner = { id: 2, name: 'Cty A', vat: '0301-001', email: '' };
const C: Ts24Partner = { id: 3, name: 'Cty C', vat: '', email: '' };

function setup(partner: { id: number; name: string } | null, candidates: Ts24Partner[], disabled = false) {
  const onPick = vi.fn();
  const view = render(<PartnerCell label="Khách dòng 2" partner={partner} candidates={candidates} disabled={disabled} onPick={onPick} />);
  return { onPick, ...view };
}
const box = () => screen.getByRole('combobox', { name: 'Khách dòng 2' });

describe('PartnerCell', () => {
  it('một khách hiện tên, không có khách hiện –, đều không có ô chọn', () => {
    const { container, unmount } = setup({ id: 1, name: 'Cty A' }, []);
    expect(container).toHaveTextContent('Cty A');
    expect(screen.queryByRole('combobox')).toBeNull();
    unmount();
    expect(setup(null, []).container).toHaveTextContent('–');
  });

  it('nhiều khách: chọn sẵn khách của dòng, mục chỉ nối phần có giá trị, trùng tên vẫn phân biệt được', () => {
    setup({ id: 2, name: 'Cty A' }, [A, B, C]);
    expect(box()).toHaveValue('2');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Cty A · 0301 · a@x.vn', 'Cty A · 0301-001', 'Cty C']);
  });

  it('dưới ô hiện MST, email của khách đang chọn và số khách trùng', () => {
    const { unmount } = setup({ id: 1, name: 'Cty A' }, [A, B, C]);
    expect(box()).toHaveAccessibleDescription('0301 · a@x.vn 3 khách trùng MST');
    unmount();
    setup({ id: 3, name: 'Cty C' }, [A, B, C]);
    expect(box()).toHaveAccessibleDescription('3 khách trùng MST');
  });

  it('chọn khách khác thì báo đúng khách; bị khóa thì ô chọn khóa', () => {
    const { onPick, unmount } = setup({ id: 2, name: 'Cty A' }, [A, B, C]);
    fireEvent.change(box(), { target: { value: '1' } });
    expect(onPick).toHaveBeenCalledWith(A);
    unmount();
    setup({ id: 2, name: 'Cty A' }, [A, B], true);
    expect(box()).toBeDisabled();
  });
});
