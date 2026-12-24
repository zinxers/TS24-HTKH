import { fireEvent, render, screen } from '@testing-library/react';
import type { Ts24Partner } from '@ts24-htkh/shared';
import { describe, expect, it, vi } from 'vitest';
import { PartnerCell, partnerHint } from './PartnerCell';

const A: Ts24Partner = { id: 1, name: 'Cty A', vat: '0301', email: 'a@x.vn' };
const B: Ts24Partner = { id: 2, name: 'Cty A', vat: '0301-001', email: '' };
const C: Ts24Partner = { id: 3, name: 'Cty C', vat: '', email: '' };

function setup(partner: { id: number; name: string } | null, candidates: Ts24Partner[], disabled = false, mst = '0301') {
  const onPick = vi.fn();
  const view = render(<PartnerCell label="Khách dòng 2" mst={mst} partner={partner} candidates={candidates} disabled={disabled} onPick={onPick} />);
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

  it('tìm theo tên (không khách nào đúng MST) thì nói rõ; đủ 20 khách thì báo có thể còn nữa', () => {
    const { unmount } = setup({ id: 1, name: 'Cty A' }, [A, B, C], false, '999');
    expect(screen.getByText('3 khách có tên chứa MST')).toBeInTheDocument();
    unmount();
    const twenty = Array.from({ length: 20 }, (_, i) => ({ ...A, id: i + 1, vat: '0301234567-001' }));
    setup(twenty[1]!, twenty, false, '0301234567001');
    expect(screen.getByText('20 khách trùng MST, có thể còn nữa')).toBeInTheDocument(); // MST 13 số viết liền vẫn là đúng MST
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

describe('partnerHint', () => {
  const r = (mst: string, state = 'wait', candidates: Ts24Partner[] = [A, B]) => ({ mst, state, candidates });
  it('tách dòng trùng MST và dòng chỉ tìm được theo tên', () => {
    expect(partnerHint([r('0301'), r('0301', 'ok'), r('0301', 'wait', [])])).toBe('1 dòng có nhiều khách trùng MST. Kiểm tra cột Khách trước khi tạo.');
    expect(partnerHint([r('999'), r('999')])).toBe('2 dòng có nhiều khách tìm theo tên. Kiểm tra cột Khách trước khi tạo.');
    expect(partnerHint([r('0301'), r('999')])).toBe('1 dòng có nhiều khách trùng MST, 1 dòng có nhiều khách tìm theo tên. Kiểm tra cột Khách trước khi tạo.');
    expect(partnerHint([r('0301', 'ok')])).toBeNull();
  });
});
