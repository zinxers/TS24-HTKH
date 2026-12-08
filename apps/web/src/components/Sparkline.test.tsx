import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Sparkline } from './Sparkline';

describe('Sparkline', () => {
  it('vẽ polyline đủ điểm, chuẩn hóa theo max, có nhãn', () => {
    render(<Sparkline values={[0, 5, 10]} label="Ticket 12 tuần" />);
    const svg = screen.getByRole('img', { name: 'Ticket 12 tuần' });
    expect(svg.querySelector('polyline')!.getAttribute('points')).toBe('0.0,38.0 60.0,21.0 120.0,4.0');
  });

  it('nét có pathLength=1 để vẽ dần', () => {
    render(<Sparkline values={[1, 2]} label="x" />);
    expect(screen.getByRole('img', { name: 'x' }).querySelector('polyline')!.getAttribute('pathLength')).toBe('1');
  });

  it('toàn 0, một điểm hoặc rỗng: không NaN', () => {
    const { container } = render(
      <>
        <Sparkline values={[0, 0]} label="a" />
        <Sparkline values={[7]} label="b" />
        <Sparkline values={[]} label="c" />
      </>,
    );
    expect(container.innerHTML).not.toContain('NaN');
  });
});
