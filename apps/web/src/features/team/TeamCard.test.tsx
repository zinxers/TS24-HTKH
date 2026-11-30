import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TeamCard } from './TeamCard';

describe('TeamCard', () => {
  it.each([
    ['TaxOnline', 'taxonline'],
    ['iBHXH', 'ibhxh'],
    ['iXHD', 'ixhd'],
  ])('%s dùng đúng ảnh', (shortName, file) => {
    const { container } = render(<TeamCard shortName={shortName} name="Tên đầy đủ" />);
    const imgs = [...container.querySelectorAll('img')];
    expect(imgs.map((i) => i.getAttribute('src')).sort()).toEqual([`/teams/${file}-art.webp`, `/teams/${file}-icon.webp`]);
    expect(imgs.every((i) => i.getAttribute('alt') === '')).toBe(true);
    expect(container).toHaveTextContent(`${shortName}Tên đầy đủ`);
  });

  it('team lạ: chữ cái đầu, không ảnh', () => {
    const { container } = render(<TeamCard shortName="khác" name="Team khác" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.team-card-ic')).toHaveTextContent('K');
  });

  it('icon truyền vào thay chữ cái đầu', () => {
    const { container } = render(<TeamCard shortName="Tổng quan phòng" icon={<svg />} />);
    expect(container.querySelector('.team-card-ic svg')).not.toBeNull();
    expect(container.querySelector('.team-card-ic')).toHaveTextContent('');
  });
});
