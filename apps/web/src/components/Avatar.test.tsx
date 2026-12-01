import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Avatar, initials } from './Avatar';

const props = { userId: 'u1', fullName: 'Lê Văn Một', size: 36 } as const;
const img = (c: HTMLElement) => c.querySelector('img');

describe('initials', () => {
  it.each([
    ['Lê Văn Một', 'LM'],
    ['  Một ', 'M'],
    ['', ''],
  ])('%j → %j', (name, expected) => expect(initials(name)).toBe(expected));
});

describe('Avatar', () => {
  it('chưa có ảnh: chữ cái đầu, không có img', () => {
    const { container } = render(<Avatar {...props} avatarKey={null} />);
    expect(container).toHaveTextContent('LM');
    expect(img(container)).toBeNull();
  });

  it('có ảnh: img trang trí, đúng src', () => {
    const { container } = render(<Avatar {...props} avatarKey="k1" />);
    expect(img(container)).toHaveAttribute('src', '/api/v1/users/u1/avatar?v=k1');
    expect(img(container)).toHaveAttribute('alt', '');
  });

  it('là trang trí: ẩn với trình đọc màn hình, nhận cỡ', () => {
    const { container } = render(<Avatar {...props} size={96} avatarKey="k1" />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(container.firstElementChild).toHaveClass('avatar', 's96');
  });

  it('ảnh lỗi: lùi về chữ cái đầu; khóa mới thì thử lại', () => {
    const { container, rerender } = render(<Avatar {...props} avatarKey="k1" />);
    fireEvent.error(img(container)!);
    expect(img(container)).toBeNull();
    expect(container).toHaveTextContent('LM');
    rerender(<Avatar {...props} avatarKey="k2" />);
    expect(img(container)).toHaveAttribute('src', '/api/v1/users/u1/avatar?v=k2');
  });

  it('ảnh lỗi: cùng ô đổi sang người khác thì thử lại', () => {
    const { container, rerender } = render(<Avatar {...props} avatarKey="k1" />);
    fireEvent.error(img(container)!);
    rerender(<Avatar {...props} userId="u2" avatarKey="k1" />);
    expect(img(container)).toHaveAttribute('src', '/api/v1/users/u2/avatar?v=k1');
  });
});
